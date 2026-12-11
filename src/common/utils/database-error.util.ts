export function isUniqueConstraintViolation(
  error: unknown,
  constraint: string,
): boolean {
  if (typeof error !== 'object' || error === null) {
    return false;
  }

  const dbError = error as {
    sqlState?: string;
    constraint?: string;
  };

  return dbError.sqlState === '23505' && dbError.constraint === constraint;
}
