import {
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';

@ValidatorConstraint({ name: 'isOptionalNotNull' })
class IsOptionalNotNullConstraint implements ValidatorConstraintInterface {
  validate(value: unknown): boolean {
    return value !== null;
  }

  defaultMessage(args: ValidationArguments): string {
    return `${args.property} must not be null.`;
  }
}

export const IsOptionalNotNull = () => Validate(IsOptionalNotNullConstraint);
