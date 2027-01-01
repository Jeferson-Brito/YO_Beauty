import { prisma } from '../config/prisma';
import { contentTypeOf, detectImage, imageKey } from '../utils/images';
import { AppError } from '../lib/errors';

const reviewChangeWindowMs = 24 * 60 * 60 * 1000;

type ReviewViewer = { id: string; role: string } | { guestHash: string };

const reviewSelect = {
  id: true,
  rating: true,
  comment: true,
  photos: true,
  createdAt: true,
  editedAt: true,
  userId: true,
  guestHash: true,
  user: { select: { name: true, role: true } },
} as const;
const ownReviewSelect = { id: true, rating: true, comment: true, photos: true, createdAt: true } as const;

function isAdmin(viewer?: ReviewViewer) {
  return Boolean(viewer && 'role' in viewer && viewer.role === 'ADMIN');
}

function enforceChangeWindow(createdAt: Date, viewer: ReviewViewer) {
  if (!isAdmin(viewer) && Date.now() - createdAt.getTime() >= reviewChangeWindowMs) {
    throw new AppError(403, 'O prazo de 24 horas para alterar ou excluir esta avaliação terminou.', 'REVIEW_WINDOW_EXPIRED');
  }
}

async function activeProduct(slug: string) {
  const product = await prisma.product.findFirst({
    where: { slug, status: 'ACTIVE' },
    select: { id: true },
  });
  if (!product) throw new AppError(404, 'Produto não encontrado.', 'PRODUCT_NOT_FOUND');
  return product;
}

async function guestCanReview(productId: string, guestHash: string) {
  return Boolean(await prisma.order.findFirst({
    where: { guestHash, userId: null, orderStatus: { not: 'CANCELLED' }, items: { some: { productId } } },
    select: { id: true },
  }));
}

function authorFilter(viewer?: ReviewViewer) {
  if (!viewer) return undefined;
  return 'guestHash' in viewer ? { guestHash: viewer.guestHash } : { userId: viewer.id };
}

export const reviewService = {
  async list(slug: string, viewer?: ReviewViewer, voterKey?: string) {
    const { id: productId } = await activeProduct(slug);
    const where = { productId };
    const author = authorFilter(viewer);
    const [reviews, distribution, canReview] = await Promise.all([
      prisma.productReview.findMany({ where, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 100, select: { ...reviewSelect, _count: { select: { helpfulVotes: true } }, helpfulVotes: { where: { voterKey: voterKey ?? '' }, select: { reviewId: true } } } }),
      prisma.productReview.groupBy({ by: ['rating'], where, _count: { _all: true } }),
      viewer && 'guestHash' in viewer ? guestCanReview(productId, viewer.guestHash) : Boolean(viewer),
    ]);
    const count = distribution.reduce((sum, group) => sum + group._count._all, 0);
    const points = distribution.reduce((sum, group) => sum + group.rating * group._count._all, 0);
    return {
      summary: {
        average: count ? Math.round(points * 10 / count) / 10 : null,
        count,
        distribution: distribution.map(group => ({ rating: group.rating, count: group._count._all })),
      },
      canReview,
      reviews: reviews.map(review => ({
        id: review.id,
        authorName: review.user?.role === 'ADMIN' ? 'Equipe Yo Beauty' : review.user?.name || 'Cliente visitante',
        rating: review.rating,
        comment: review.comment,
        photos: review.photos,
        createdAt: review.createdAt.toISOString(),
        edited: review.editedAt !== null,
        helpfulCount: review._count.helpfulVotes,
        helpful: review.helpfulVotes.length > 0,
        mine: Boolean(author && (author.guestHash ? review.guestHash === author.guestHash : review.userId === author.userId)),
      })),
    };
  },

  async save(slug: string, viewer: ReviewViewer | undefined, input: { rating: number; comment: string; keepPhotos?: string[] }, files: Buffer[] = [], reviewId?: string) {
    const { id: productId } = await activeProduct(slug);
    if (!viewer) {
      throw new AppError(401, 'Entre na sua conta ou use o navegador em que comprou este produto sem cadastro.', 'REVIEW_ACCESS_REQUIRED');
    }
    if ('guestHash' in viewer) {
      if (!(await guestCanReview(productId, viewer.guestHash))) {
        throw new AppError(403, 'Para avaliar sem cadastro, use o navegador em que fez o pedido deste produto.', 'REVIEW_PURCHASE_REQUIRED');
      }
    }
    const uploads = files.map(file => {
      const ext = detectImage(file);
      if (!ext || ext === 'gif') throw new AppError(422, 'Envie fotos JPG, PNG ou WebP.', 'INVALID_REVIEW_PHOTO');
      return { key: imageKey('reviews', ext), contentType: contentTypeOf(ext), data: new Uint8Array(file) };
    });

    const author = 'guestHash' in viewer ? { guestHash: viewer.guestHash } : { userId: viewer.id };
    return prisma.$transaction(async tx => {
      const previous = reviewId
        ? await tx.productReview.findFirst({ where: { id: reviewId, productId, ...author }, select: ownReviewSelect })
        : null;
      if (reviewId && !previous) {
        throw new AppError(404, 'Somente o autor pode editar esta avaliação.', 'REVIEW_NOT_FOUND');
      }
      if (previous) enforceChangeWindow(previous.createdAt, viewer);
      const oldPhotos = previous?.photos ?? [];
      const retained = [...new Set(input.keepPhotos ?? oldPhotos)];
      if (retained.some(url => !oldPhotos.includes(url))) {
        throw new AppError(422, 'Uma das fotos não pertence a esta avaliação.', 'INVALID_REVIEW_PHOTO');
      }
      if (retained.length + uploads.length > 3) {
        throw new AppError(422, 'A avaliação pode ter até três fotos.', 'TOO_MANY_REVIEW_PHOTOS');
      }

      const photos = [...retained, ...uploads.map(file => '/uploads/' + file.key)];
      if (previous && previous.rating === input.rating && previous.comment === input.comment &&
        photos.length === oldPhotos.length && photos.every((url, index) => url === oldPhotos[index])) {
        return previous;
      }
      if (uploads.length) await tx.storedImage.createMany({ data: uploads });
      const data = { rating: input.rating, comment: input.comment, photos };
      const review = previous
        ? await tx.productReview.update({ where: { id: previous.id }, data: { ...data, editedAt: new Date() }, select: ownReviewSelect })
        : await tx.productReview.create({ data: { productId, ...author, ...data }, select: ownReviewSelect });
      const removed = oldPhotos.filter(url => !retained.includes(url)).map(url => url.slice('/uploads/'.length));
      if (removed.length) await tx.storedImage.deleteMany({ where: { key: { in: removed, startsWith: 'reviews/' } } });
      return review;
    }, { isolationLevel: 'Serializable' });
  },

  async setHelpful(slug: string, reviewId: string, voterKey: string, helpful: boolean, viewer?: ReviewViewer) {
    const { id: productId } = await activeProduct(slug);
    const review = await prisma.productReview.findFirst({ where: { id: reviewId, productId }, select: { userId: true, guestHash: true } });
    if (!review) throw new AppError(404, 'Avaliação não encontrada.', 'REVIEW_NOT_FOUND');
    if (viewer && ('guestHash' in viewer ? review.guestHash === viewer.guestHash : review.userId === viewer.id)) {
      throw new AppError(403, 'Você não pode votar na própria avaliação.', 'OWN_REVIEW_VOTE');
    }
    if (helpful) {
      await prisma.reviewHelpfulVote.createMany({ data: [{ reviewId, voterKey }], skipDuplicates: true });
    } else {
      await prisma.reviewHelpfulVote.deleteMany({ where: { reviewId, voterKey } });
    }
  },

  async remove(slug: string, reviewId: string, viewer?: ReviewViewer) {
    if (!viewer) throw new AppError(401, 'Acesso à avaliação indisponível neste navegador.', 'UNAUTHENTICATED');
    const { id: productId } = await activeProduct(slug);
    const admin = isAdmin(viewer);
    await prisma.$transaction(async tx => {
      const where = { id: reviewId, productId, ...(admin ? {} : authorFilter(viewer)) };
      const review = await tx.productReview.findFirst({ where, select: { photos: true, createdAt: true } });
      if (!review) throw new AppError(404, 'Avaliação não encontrada ou indisponível para esta sessão.', 'REVIEW_NOT_FOUND');
      enforceChangeWindow(review.createdAt, viewer);
      await tx.productReview.delete({ where: { id: reviewId } });
      const keys = review.photos.map(url => url.slice('/uploads/'.length));
      if (keys.length) await tx.storedImage.deleteMany({ where: { key: { in: keys, startsWith: 'reviews/' } } });
    }, { isolationLevel: 'Serializable' });
  },
};
