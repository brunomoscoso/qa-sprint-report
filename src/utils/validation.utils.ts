import type { ProjectConfig } from '../types/query.types.js';

export class ConfigurationError extends Error {}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function hasText(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

export function validateProjects(
  value: unknown,
): asserts value is ProjectConfig[] {
  if (!Array.isArray(value)) {
    throw new ConfigurationError(
      'A configuração de projetos deve ser uma lista.',
    );
  }
  const identifiers = new Set<string>();
  for (const project of value) {
    if (!isRecord(project) || !hasText(project.project)) {
      throw new ConfigurationError('Cada projeto deve ter um nome não vazio.');
    }
    if (
      Array.from(project.project).some(
        (character) =>
          character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
      )
    ) {
      throw new ConfigurationError(
        'O nome do projeto contém caracteres de controlo.',
      );
    }
    const identifier = project.project.trim();
    if (identifiers.has(identifier)) {
      throw new ConfigurationError('Existem nomes de projetos duplicados.');
    }
    identifiers.add(identifier);
    if (
      project.sprint !== undefined &&
      (!hasText(project.sprint) ||
        Array.from(project.sprint).some(
          (character) =>
            character.charCodeAt(0) < 32 || character.charCodeAt(0) === 127,
        ))
    ) {
      throw new ConfigurationError(
        `Projeto ${identifier}: o prefixo da sprint deve conter texto sem caracteres de controlo.`,
      );
    }
    if (project.currentSprintNumber !== undefined || project.previousSprintNumber !== undefined) {
      if (!hasText(project.sprint)) {
        throw new ConfigurationError(
          `Projeto ${identifier}: configure sprint para as sprints atual e anterior.`,
        );
      }
      for (const field of ['currentSprintNumber', 'previousSprintNumber'] as const) {
        const value = project[field];
        if (!(typeof value === 'number' && Number.isSafeInteger(value) && value > 0) &&
          !(typeof value === 'string' && /^[a-z0-9]+(?:[_-][a-z0-9]+)*$/i.test(value))) {
          throw new ConfigurationError(
            `Projeto ${identifier}: configure ${field} como inteiro positivo ou texto com letras, numeros, _ ou -.`,
          );
        }
      }
      if (String(project.currentSprintNumber) === String(project.previousSprintNumber)) {
        throw new ConfigurationError('As sprints atual e anterior devem ser diferentes.');
      }
    }
    if (!Array.isArray(project.sprintsID)) {
      throw new ConfigurationError(
        'Cada projeto deve declarar uma lista de sprints.',
      );
    }
    const sprintIds = new Set<number>();
    for (const sprint of project.sprintsID) {
      if (
        !isRecord(sprint) ||
        typeof sprint.id !== 'number' ||
        !Number.isSafeInteger(sprint.id) ||
        sprint.id <= 0
      ) {
        throw new ConfigurationError(
          'O ID de sprint deve ser um inteiro positivo seguro.',
        );
      }
      if (sprint.name !== undefined && !hasText(sprint.name)) {
        throw new ConfigurationError(
          'O nome da sprint deve conter texto quando fornecido.',
        );
      }
      if (sprintIds.has(sprint.id)) {
        throw new ConfigurationError(
          'Existem IDs de sprint duplicados no mesmo projeto.',
        );
      }
      sprintIds.add(sprint.id);
    }
  }
}
