import { app } from './app';
import { env } from './config/env';
import { expireOrderReservations } from './services/order.service';

let expiring = false;
async function sweepReservations() {
  if (expiring) return;
  expiring = true;
  try {
    await expireOrderReservations();
  } catch (error) {
    console.error('Falha ao liberar reservas vencidas.', error);
  } finally {
    expiring = false;
  }
}

app.listen(env.PORT, () => {
  console.log(`Yo Beauty API ouvindo em http://localhost:${env.PORT}`);
  void sweepReservations();
  setInterval(sweepReservations, 15_000).unref();
});
