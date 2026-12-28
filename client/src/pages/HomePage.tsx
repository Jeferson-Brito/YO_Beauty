import { ArrowRight, Heart, MessageCircle, Package } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ProductCard } from '../components/catalog/ProductCard';
import { BrandArt } from '../components/visuals/BrandArt';
import { useHome } from '../context/ShopContext';
import type { StoreBanner } from '../types/catalog';

export function HomePage() {
  const home = useHome();
  const data = home.data?.data;
  if (!data) return null;

  const hero = data.banners.find((banner) => banner.position === 'hero');
  const leftPromo = data.banners.find((banner) => banner.position === 'promo-left');
  const rightPromo = data.banners.find((banner) => banner.position === 'promo-right');
  const sections = data.sections.filter((section) => section.products.length > 0);
  const featured = sections.find((section) => section.placement === 'home-grid') ?? sections[0];
  const blocks = sections.filter((section) => section !== featured && ['home-block', 'home-extra'].includes(section.placement));

  return (
    <main>
      <Hero banner={hero} />
      {data.homeCategories.length > 0 && (
        <nav aria-label="Comprar por categoria" className="store-wrap pt-7 sm:pt-10">
          <div className="mb-5 flex items-center justify-between gap-3">
            <h2 className="type-section">Categorias</h2>
            <Link to="/produtos" className="text-link inline-flex items-center gap-2 text-sm font-semibold">
              Ver produtos <ArrowRight size={16} aria-hidden />
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-6">
            {data.homeCategories.map((category) => (
              <Link key={category.id} to={'/categoria/' + category.slug} className="group text-center text-[13px] font-semibold hover:text-magenta-700 sm:text-base">
                <div className="mx-auto mb-2 aspect-square w-full max-w-28 overflow-hidden rounded-full border border-blush-200 bg-blush-50 transition group-hover:border-magenta-500">
                  <BrandArt slug={category.slug} label={category.name} imageUrl={category.imageUrl || category.productImageUrls?.[0]} alt="" fit="contain" />
                </div>
                {category.name}
              </Link>
            ))}
          </div>
        </nav>
      )}
      {featured ? (
        <section data-reveal className="store-wrap py-8 sm:py-12">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
            <h2 className="type-section">{featured.title}</h2>
            <span className="mb-3 hidden h-px flex-1 bg-blush-200 sm:block" />
            {featured.buttonUrl ? (
              <Link to={featured.buttonUrl} className="text-link text-xs font-semibold tracking-[0.16em] uppercase sm:mb-2">
                {featured.buttonText || 'Ver todos'}
              </Link>
            ) : null}
          </div>
          <div className="product-grid grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {featured.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      ) : null}
      {blocks.map((section) => (
        <section data-reveal key={section.id} className="store-wrap py-8">
          <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:gap-4">
            <h2 className="type-section">{section.title}</h2>
            <span className="mb-3 hidden h-px flex-1 bg-blush-200 sm:block" />
            {section.buttonUrl ? (
              <Link to={section.buttonUrl} className="text-link text-xs font-semibold tracking-[0.16em] uppercase sm:mb-2">
                {section.buttonText || 'Ver todos'}
              </Link>
            ) : null}
          </div>
          {section.subtitle ? <p className="type-body mb-4">{section.subtitle}</p> : null}
          <div className="product-grid grid grid-cols-2 items-stretch gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {section.products.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      ))}
      <div className="store-wrap">
        <div className="benefits-strip grid grid-cols-1 gap-4 py-5 sm:grid-cols-3 sm:py-7">
          <div><Package size={19} /><span>Entrega para todo o Brasil<small>Consulte as opções de frete</small></span></div>
          <div><Heart size={19} /><span>Um cuidado só seu<small>Beleza para cada momento</small></span></div>
          <div><MessageCircle size={19} /><span>Atendimento de pertinho<small>Fale com a gente pelo WhatsApp</small></span></div>
        </div>
      </div>
      <section data-reveal className="store-wrap pb-4 pt-10">
        <div className="beauty-note relative overflow-hidden rounded-[2rem] border border-blush-200 bg-blush-50 px-6 py-12 text-center sm:px-12 sm:py-16">
          <Heart className="mx-auto mb-4 text-magenta-500" size={24} strokeWidth={1.3} aria-hidden />
          <p className="type-note !text-[10px]">Do nosso cantinho para o seu</p>
          <h2 className="type-title mx-auto mt-3 max-w-lg">Pequenos cuidados.<br /><em>Grandes sorrisos.</em></h2>
          <p className="type-body mx-auto mt-4 max-w-md">Makes, cosméticos e acessórios para deixar a sua rotina ainda mais sua.</p>
          <Link to="/produtos" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-magenta-700">Encontre seu próximo favorito <ArrowRight size={16} /></Link>
        </div>
      </section>
      {leftPromo || rightPromo ? (
        <section data-reveal className={`store-wrap grid gap-5 pb-10 ${leftPromo && rightPromo ? 'lg:grid-cols-2' : 'grid-cols-1'}`}>
          {leftPromo ? <PromoBanner banner={leftPromo} align="left" slug="kits" /> : null}
          {rightPromo ? <PromoBanner banner={rightPromo} align="right" slug="lancamentos" /> : null}
        </section>
      ) : null}
    </main>
  );
}

function Hero({ banner }: { banner?: StoreBanner }) {
  const background = banner?.imageUrl || '/home/hero-fundo.jpg';
  return (
    <section className="store-wrap pt-3 sm:pt-5">
      <div className="hero-scene relative min-h-[320px] overflow-hidden rounded-2xl bg-magenta-900 text-white sm:min-h-[360px] lg:min-h-[400px]">
        <img fetchPriority="high" src={background} alt="" className="absolute inset-0 h-full w-full object-cover object-[62%_center] sm:object-right" />
        <div className="hero-shade absolute inset-0" />
        <div className="hero-motion absolute inset-0" aria-hidden="true"><span className="hero-glint hero-glint-one" /><span className="hero-glint hero-glint-two" /><span className="hero-glint hero-glint-three" /></div>
        <div className="hero-copy relative z-10 flex min-h-[320px] max-w-xl flex-col justify-center px-5 py-7 sm:min-h-[360px] sm:px-12 lg:min-h-[400px] lg:px-16">
          <p className="max-w-[16rem] text-balance text-[11px] leading-5 tracking-[0.12em] text-gold-300 uppercase sm:text-xs">
            {banner?.eyebrow || 'Beleza, autocuidado e confiança em um só lugar'}
          </p>
          <h1 className="mt-5 font-script text-[clamp(2.65rem,11vw,3.6rem)] leading-[0.98] font-medium tracking-[-0.035em] text-white sm:text-[4.5rem] lg:text-[4.75rem]">Sua beleza,<br /><em className="text-gold-300">do seu jeito.</em></h1>
          <p className="mt-5 max-w-[200px] text-sm leading-6 text-white sm:max-w-xs">{banner?.subtitle || 'Mais beleza para o seu dia a dia'}</p>
          <Link
            to={banner?.buttonUrl || '/produtos'}
            className="hero-cta mt-5 inline-flex min-h-12 w-fit items-center gap-5 rounded-full bg-white px-6 py-3 text-sm font-bold text-magenta-900"
          >
            {banner?.buttonText && banner.buttonText !== 'COMPRE AGORA' ? banner.buttonText : 'Compre agora'} <ArrowRight size={17} aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}

function PromoBanner({ banner, align, slug }: { banner: StoreBanner; align: 'left' | 'right'; slug: string }) {
  const photo = banner.imageUrl || (slug === 'kits' ? '/home/card-kits.jpg' : '/home/card-lancamentos.jpg');
  const imageOnRight = align === 'left';
  return (
    <article className="relative overflow-hidden rounded-[28px] bg-[#de2c5e] text-white sm:min-h-64">
      <div className="relative sm:static">
        <img
          src={photo}
          alt={banner.altText || banner.title}
          className={`h-44 w-full object-cover sm:absolute sm:inset-y-0 sm:h-full ${imageOnRight ? 'object-[72%_center] sm:right-0 sm:w-[58%]' : 'promo-mouth object-[18%_center] sm:left-0 sm:w-[42%] sm:object-[22%_center]'}`}
        />
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-b from-transparent to-[#de2c5e] sm:hidden" />
      </div>
      {imageOnRight ? (
        <div className="absolute inset-y-0 right-0 hidden w-[58%] bg-[linear-gradient(to_right,#de2c5e_0%,#de2c5e_18%,rgba(222,44,94,0.45)_48%,transparent_76%)] sm:block" />
      ) : null}
      <div className={`relative z-10 flex flex-col items-center justify-center px-6 py-6 text-center sm:absolute sm:inset-y-0 sm:px-5 ${imageOnRight ? 'sm:left-0 sm:w-[50%]' : 'sm:right-0 sm:w-[54%]'}`}>
        <p className="text-xs font-semibold tracking-[0.16em] uppercase sm:text-base">{banner.eyebrow || banner.title}</p>
        <p className="type-title mt-1 flex w-full items-center justify-center text-center text-[2.35rem] text-balance !text-white sm:min-h-32 sm:text-[2.65rem]">{banner.title}</p>
        {banner.subtitle ? <p className="mt-2 text-sm text-white/85">{banner.subtitle}</p> : null}
        {banner.buttonUrl ? (
          <Link to={banner.buttonUrl} className="outline-light mt-4 inline-flex rounded-full border border-white/85 px-5 py-1.5 text-[11px] font-medium tracking-[0.16em] uppercase sm:mt-3">
            {banner.buttonText} →
          </Link>
        ) : null}
      </div>
    </article>
  );
}
