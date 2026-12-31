export function validateEnvironment(config: Record<string, unknown>) {
  // Validate PORT (optional, defaults to 3000).
  if (config.PORT !== undefined) {
    validateInteger(config.PORT, 'PORT', 1, 65535);
  }

  // Validate BASE_URL.
  validateBaseUrl(config.BASE_URL);

  // Validate database URLs.
  validatePostgresUrl(config.DATABASE_URL, 'DATABASE_URL');
  validatePostgresUrl(config.DIRECT_URL, 'DIRECT_URL');

  // Validate URL_EXPIRY_DAYS (optional, defaults to 30).
  if (config.URL_EXPIRY_DAYS !== undefined) {
    validateInteger(config.URL_EXPIRY_DAYS, 'URL_EXPIRY_DAYS', 1, 365);
  }

  // Validate CURRENT_KEY_VERSION.
  const currentKeyVersion = validateInteger(
    config.CURRENT_KEY_VERSION,
    'CURRENT_KEY_VERSION',
    1,
  );

  // Validate all configured versioned secret keys.
  for (const [name, value] of Object.entries(config)) {
    if (name.startsWith('SECRET_KEY_V')) {
      const match = /^SECRET_KEY_V(\d+)$/.exec(name);

      if (
        !match ||
        !Number.isSafeInteger(Number(match[1])) ||
        Number(match[1]) < 1
      ) {
        throw new Error(`${name} is not a valid secret key variable name.`);
      }

      if (typeof value !== 'string' || !/^[0-9a-fA-F]{64}$/.test(value)) {
        throw new Error(`${name} must be a valid 32-byte hexadecimal key.`);
      }
    }
  }

  if (config[`SECRET_KEY_V${currentKeyVersion}`] === undefined) {
    throw new Error(`SECRET_KEY_V${currentKeyVersion} is required.`);
  }

  // Validate Swagger configuration.
  validateSwaggerUrl(config.SWAGGER_URL);

  if (
    typeof config.SWAGGER_USERNAME !== 'string' ||
    !config.SWAGGER_USERNAME.trim() ||
    typeof config.SWAGGER_PASSWORD !== 'string' ||
    !config.SWAGGER_PASSWORD.trim()
  ) {
    throw new Error('Swagger username and password are required.');
  }

  // Validate ADMIN_API_KEY.
  if (
    typeof config.ADMIN_API_KEY !== 'string' ||
    !config.ADMIN_API_KEY.trim()
  ) {
    throw new Error('ADMIN_API_KEY is required.');
  }

  // Validate REDIS_URL (optional).
  if (config.REDIS_URL !== undefined && config.REDIS_URL !== '') {
    validateRedisUrl(config.REDIS_URL);
  }

  // Validate TRUST_PROXY_HOPS (optional, defaults to 0).
  if (config.TRUST_PROXY_HOPS !== undefined) {
    validateInteger(config.TRUST_PROXY_HOPS, 'TRUST_PROXY_HOPS', 0);
  }

  // Validate cache TTLs (optional, defaults to 300 seconds).
  for (const name of [
    'URL_SAFETY_CACHE_TTL_SECONDS',
    'URL_REDIRECT_CACHE_TTL_SECONDS',
  ]) {
    if (config[name] !== undefined) {
      validateInteger(config[name], name, 1);
    }
  }

  return config;
}

function validateInteger(
  value: unknown,
  name: string,
  min: number,
  max?: number,
): number {
  const number = Number(value);

  if (
    typeof value !== 'string' ||
    !value.trim() ||
    !Number.isSafeInteger(number) ||
    number < min ||
    (max !== undefined && number > max)
  ) {
    const range =
      max === undefined ? `at least ${min}` : `between ${min} and ${max}`;

    throw new Error(`${name} must be an integer ${range}.`);
  }

  return number;
}

function validateBaseUrl(value: unknown): void {
  if (typeof value !== 'string' || !value.trim()) {
    throw new Error('BASE_URL is required.');
  }

  try {
    const url = new URL(value);

    if (
      !['http:', 'https:'].includes(url.protocol) ||
      !url.hostname ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      value !== value.trim() ||
      value.endsWith('/')
    ) {
      throw new Error();
    }
  } catch {
    throw new Error(
      'BASE_URL must be a valid HTTP or HTTPS URL without credentials, query, fragment, or trailing slash.',
    );
  }
}

function validateSwaggerUrl(value: unknown): void {
  if (typeof value !== 'string' || !/^\/(?!\/)[^\s?#]*[^\s?#/]$/.test(value)) {
    throw new Error(
      'SWAGGER_URL must be a local route path without a trailing slash (e.g. /docs).',
    );
  }
}

function validatePostgresUrl(value: unknown, name: string): void {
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

function validateRedisUrl(value: unknown): void {
  let url: URL;

  try {
    if (typeof value !== 'string' || !value.trim()) {
      throw new Error();
    }

    url = new URL(value);
  } catch {
    throw new Error('REDIS_URL must be a valid Redis connection URL.');
  }

  if (!url.hostname || !['redis:', 'rediss:'].includes(url.protocol)) {
    throw new Error('REDIS_URL must be a valid Redis connection URL.');
  }
}
