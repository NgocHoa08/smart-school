import { app } from "./app.js";
import { initDatabase, getDatabaseMode } from "./config/supabase.js";

const PORT = Number(process.env.PORT || 4000);

async function bootstrap() {
  await initDatabase();
  app.listen(PORT, () => {
    console.log(
      `[EDU-SMART-SCHOOL v4.0] 7-Layer / 31-Module Backend running at http://localhost:${PORT}/api/v1 (DB: ${getDatabaseMode()})`
    );
  });
}

if (!process.env.VERCEL) {
  bootstrap().catch((err) => {
    console.error("Failed to bootstrap backend:", err);
    process.exit(1);
  });
}

export default app;
