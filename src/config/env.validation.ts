export function validateEnvironment(config: Record<string, unknown>) {
  // Validate SWAGGER.
  if (typeof config.SWAGGER_URL !== 'string' || !config.SWAGGER_URL.trim()) {
    throw new Error('SWAGGER_URL is required.');
  }
  if (!config.SWAGGER_USERNAME || !config.SWAGGER_PASSWORD) {
    throw new Error('Swagger username and password is required.');
  }

  // Validate PORT (optional, defaults to 3000).
  if (config.PORT !== undefined) {
    const port = Number(config.PORT);

    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('PORT must be an integer between 1 and 65535.');
    }
  }

  // Validate DATABASE_URL.
  if (typeof config.DATABASE_URL !== 'string' || !config.DATABASE_URL.trim()) {
    throw new Error('DATABASE_URL is required.');
  }

  try {
    const databaseUrl = new URL(config.DATABASE_URL);

    if (
      !['postgres:', 'postgresql:'].includes(databaseUrl.protocol) ||
      !databaseUrl.hostname ||
      databaseUrl.pathname.length <= 1
    ) {
      throw new Error();
    }
  } catch {
    throw new Error('DATABASE_URL must be a valid PostgreSQL connection URL.');
  }

  // Validate CURRENT_KEY_VERSION.
  const currentKeyVersion = Number(config.CURRENT_KEY_VERSION);

  if (!Number.isSafeInteger(currentKeyVersion) || currentKeyVersion < 1) {
    throw new Error('CURRENT_KEY_VERSION must be a positive integer.');
  }

  // Validate the current secret key.
  const currentSecret = config[`SECRET_KEY_V${currentKeyVersion}`];

  if (
    typeof currentSecret !== 'string' ||
    !/^[0-9a-fA-F]{64}$/.test(currentSecret)
  ) {
    throw new Error(
      `SECRET_KEY_V${currentKeyVersion} must be a valid 32-byte hexadecimal key.`,
    );
  }

  // Validate all configured versioned secret keys.
  for (const [name, value] of Object.entries(config)) {
    if (name.startsWith('SECRET_KEY_V')) {
      if (typeof value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(value)) {
        throw new Error(`${name} must be a valid 32-byte hexadecimal key.`);
      }
    }
  }

  return config;
}
