import { describe, expect, it } from '@jest/globals';
import { IsString, validate } from 'class-validator';
import { IsOptionalNotNull } from './is-optional-not-null.validator.js';

class TestDto {
  @IsOptionalNotNull()
  @IsString()
  name?: unknown;
}

const validateName = (name: unknown) =>
  validate(Object.assign(new TestDto(), { name }));

describe('IsOptionalNotNull', () => {
  it.each([undefined, 'value'])('should accept %p', async (name) => {
    await expect(validateName(name)).resolves.toHaveLength(0);
  });

  it.each([null, 1])('should reject %p', async (name) => {
    await expect(validateName(name)).resolves.toHaveLength(1);
  });
});
