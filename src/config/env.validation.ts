export function validateEnvironment(config: Record<string, unknown>) {
  // Validate SWAGGER.
  if (typeof config.SWAGGER_URL !== 'string' || !config.SWAGGER_URL.trim()) {
    throw new Error('SWAGGER_URL is required.');
  }
  if (
    typeof config.SWAGGER_USERNAME !== 'string' ||
    !config.SWAGGER_USERNAME.trim() ||
    typeof config.SWAGGER_PASSWORD !== 'string' ||
    !config.SWAGGER_PASSWORD.trim()
  ) {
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
  validatePostgresUrl(config.DATABASE_URL, 'DATABASE_URL');
  validatePostgresUrl(config.DIRECT_URL, 'DIRECT_URL');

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

  // Validate BASE_URL.
  if (typeof config.BASE_URL !== 'string' || !config.BASE_URL.trim()) {
    throw new Error('BASE_URL is required.');
  }

  // Validate URL_EXPIRY_DAYS (optional, defaults to 30).
  if (config.URL_EXPIRY_DAYS !== undefined) {
    const days = Number(config.URL_EXPIRY_DAYS);

    if (!Number.isInteger(days) || days < 1 || days > 365) {
      throw new Error('URL_EXPIRY_DAYS must be an integer between 1 and 365.');
    }
  }

  // Validate ADMIN_API_KEY.
  if (
    typeof config.ADMIN_API_KEY !== 'string' ||
    !config.ADMIN_API_KEY.trim()
  ) {
    throw new Error('ADMIN_API_KEY is required.');
  }

  // Validate Redis
  if (config.REDIS_URL) {
    validateRedisUrl(config.REDIS_URL);
  }

  // Validate TRUST_PROXY_HOPS (optional, defaults to 0).
  if (config.TRUST_PROXY_HOPS !== undefined) {
    const hops = Number(config.TRUST_PROXY_HOPS);

    if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
      throw new Error('TRUST_PROXY_HOPS must be an integer between 0 and 10.');
    }
  }

  // Validate URL redirect cache TTL (optional, defaults to 300 seconds).
  if (config.URL_REDIRECT_CACHE_TTL_SECONDS !== undefined) {
    const ttl = Number(config.URL_REDIRECT_CACHE_TTL_SECONDS);

    if (!Number.isSafeInteger(ttl) || ttl < 1) {
      throw new Error(
        'URL_REDIRECT_CACHE_TTL_SECONDS must be a positive integer.',
      );
    }
  }

  return config;
}

function validatePostgresUrl(value: unknown, name: string) {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error(`${name} is required.`);
  }

  try {
    const url = new URL(value);

    if (
      !['postgres:', 'postgresql:'].includes(url.protocol) ||
      !url.hostname ||
      url.pathname.length <= 1
    ) {
      throw new Error();
    }
  } catch {
    throw new Error(`${name} must be a valid PostgreSQL connection URL.`);
  }
}

function validateRedisUrl(value: unknown) {
  const url =
    typeof value === 'string' && URL.canParse(value) ? new URL(value) : null;

  if (!url?.hostname || !['redis:', 'rediss:'].includes(url.protocol)) {
    throw new Error('REDIS_URL must be a valid Redis connection URL.');
  }
}
