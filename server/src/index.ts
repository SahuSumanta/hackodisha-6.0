import 'dotenv/config';
import { createApp } from './app';

const port = Number(process.env.PORT ?? 3000);
const frontendOrigin = process.env.FRONTEND_ORIGIN ?? 'http://localhost:4200';

createApp({ frontendOrigin }).listen(port, () => {
  console.log(`TuneKit API listening on :${port}`);
});
