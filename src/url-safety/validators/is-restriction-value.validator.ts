import {
  Validate,
  ValidationArguments,
  ValidatorConstraint,
  ValidatorConstraintInterface,
} from 'class-validator';
import { RestrictionType } from '../url-safety.types.js';
import { isValidRuleValue } from '../restriction.evaluator.js';

export const VALUE_HINTS: Record<RestrictionType, string> = {
  DOMAIN: 'a domain such as example.com',
  IP: 'an IP address or CIDR range such as 203.0.113.0/24',
  URL: 'a full http(s) URL',
  URL_PREFIX: 'a full http(s) URL',
  RESOURCE: 'a GitHub or Google Drive link',
};

@ValidatorConstraint({ name: 'isRestrictionValue' })
class IsRestrictionValueConstraint implements ValidatorConstraintInterface {
  validate(value: unknown, args: ValidationArguments): boolean {
    const { type } = args.object as { type?: string };
    if (!type || !Object.hasOwn(VALUE_HINTS, type)) return true;
    return (
      typeof value === 'string' &&
      isValidRuleValue(type as RestrictionType, value)
    );
  }

  defaultMessage(args: ValidationArguments): string {
    const { type } = args.object as { type: RestrictionType };
    return `value must be ${VALUE_HINTS[type]} for type ${type}.`;
  }
}

export const IsRestrictionValue = () => Validate(IsRestrictionValueConstraint);
