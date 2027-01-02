import { Router, type RequestHandler } from 'express';
import { env } from '../config/env';
import { cancelMyOrder, createOrderTrackingLink, getMyOrder, listMyOrders, placeOrder, quoteCart, trackOrder } from '../controllers/order.controller';
import { optionalAuth } from '../middlewares/auth';
import { orderRateLimit } from '../middlewares/rate-limit';

const limitOrder: RequestHandler = env.NODE_ENV === 'test' ? (_req, _res, next) => next() : orderRateLimit;

export const orderRoutes = Router();

orderRoutes.post('/checkout/quote', quoteCart);
orderRoutes.use('/orders', (_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

orderRoutes.post('/orders', limitOrder, optionalAuth, placeOrder);
orderRoutes.get('/orders', optionalAuth, listMyOrders);
orderRoutes.get('/orders/:id', optionalAuth, getMyOrder);
orderRoutes.post('/orders/:id/tracking-link', createOrderTrackingLink);
orderRoutes.post('/orders/:id/track', trackOrder);

orderRoutes.post('/orders/:id/cancel', limitOrder, optionalAuth, cancelMyOrder);
