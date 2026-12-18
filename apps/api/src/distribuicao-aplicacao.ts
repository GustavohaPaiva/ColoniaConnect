import type { ParticipationFunction } from "@colonia/shared";
import type { PrismaClient } from "./generated/client.js";
import { HttpError } from "./http.js";

type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];

export type EscritaAplicavel =
  | { kind: "create"; volunteerId: string; participationFunction: ParticipationFunction; classroomId: string | null; teamId: string | null }
  | { kind: "reactivate"; participationId: string; participationFunction: ParticipationFunction }
  | { kind: "replace-function"; participationId: string; participationFunction: ParticipationFunction }
  | { kind: "deactivate"; participationId: string }
  | { kind: "move"; participationId: string; participationFunction: ParticipationFunction; classroomId: string | null; teamId: string | null };

/** A ordem recebida já coloca a substituição antes da nova coordenação. O chamador precisa estar numa transação. */
export async function aplicarEscritas(tx: Tx, editionId: string, writes: readonly EscritaAplicavel[]) {
  const ids: string[] = [];
  for (const write of writes) {
    if (write.kind === "create") {
      const criada = await tx.participation.create({
        data: {
          editionId,
          volunteerId: write.volunteerId,
          participationFunction: write.participationFunction,
          classroomId: write.classroomId,
          teamId: write.teamId,
          active: true,
        },
      });
      ids.push(criada.id);
      continue;
    }
    const data = write.kind === "deactivate"
      ? { active: false }
      : write.kind === "replace-function"
        ? { participationFunction: write.participationFunction }
        : write.kind === "reactivate"
          ? { active: true, participationFunction: write.participationFunction }
          : { participationFunction: write.participationFunction, classroomId: write.classroomId, teamId: write.teamId };
    const resultado = await tx.participation.updateMany({ where: { id: write.participationId, editionId }, data });
    if (resultado.count !== 1) throw new HttpError(404, "Participação não encontrada nesta edição.");
    ids.push(write.participationId);
  }
  return ids;
}
