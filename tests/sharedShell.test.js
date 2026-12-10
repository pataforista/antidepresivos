// Candado de sincronía del shell compartido (docs/SHELL_COMPARTIDO.md).
// Falla si humano-shell / humano-palette / humano-tokens cambian sin actualizar el lock en ambos repos,
// o si el CSS compartido usa una variable que no existe.
import { describe, it, expect } from '@jest/globals';
import { checkShared } from '../scripts/check-shell.mjs';

describe('archivos compartidos del sistema humano', () => {
  it('coinciden con humano-shared.sha256 y sus variables CSS existen', () => {
    const { ok, problems } = checkShared();
    expect(problems).toEqual([]);
    expect(ok).toBe(true);
  });
});
