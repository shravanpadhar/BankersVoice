import type { PersonaId } from "../types";
import type { Persona } from "./types";
import { priya } from "./priya";
import { arjun } from "./arjun";
import { meera } from "./meera";
import { rao } from "./rao";
import { greeter } from "./greeter";

export const PERSONAS: Record<PersonaId, Persona> = { priya, arjun, meera, rao, greeter };
export const MAIN_PERSONAS: Persona[] = [priya, arjun, meera, rao];
export function getPersona(id: string): Persona {
  const p = PERSONAS[id as PersonaId];
  if (!p) throw new Error(`Unknown persona ${id}`);
  return p;
}
export type { Persona };
