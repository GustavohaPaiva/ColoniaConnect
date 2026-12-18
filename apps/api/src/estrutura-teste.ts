import { CLASSROOM_BANDS } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";

const equipesDeTeste = ["Cozinha", "Compras", "Recreação"] as const;

/** Registros explícitos dos testes. O produto não cria esta lista ao abrir uma edição. */
export async function montarEstruturaDeTeste(db: PrismaClient, editionId: string) {
  await db.classroom.createMany({
    data: CLASSROOM_BANDS.map((band) => ({
      editionId,
      name: band.name,
      ageGroup: band.ageGroup,
      minAge: band.minAge,
      maxAge: band.maxAge,
      capacity: 20,
    })),
    skipDuplicates: true,
  });
  for (const name of equipesDeTeste) {
    await db.team.upsert({
      where: { editionId_name: { editionId, name } },
      update: {},
      create: { editionId, name },
    });
  }
}
