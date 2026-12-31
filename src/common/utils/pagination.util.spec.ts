import { describe, expect, it } from '@jest/globals';
import { buildPagination } from './pagination.util.js';

describe('buildPagination', () => {
  it('should build metadata for a middle page', () => {
    expect(buildPagination(2, 10, 35)).toEqual({
      page: 2,
      limit: 10,
      total: 35,
      totalPages: 4,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });

  it.each([
    ['first page', 1, 10, 35, 4, true, false],
    ['last page', 4, 10, 35, 4, false, true],
    ['single page', 1, 10, 5, 1, false, false],
    ['exact multiple', 2, 10, 20, 2, false, true],
    ['one over a multiple', 2, 10, 21, 3, true, true],
    ['page beyond the end', 9, 10, 20, 2, false, true],
    ['no records', 1, 10, 0, 0, false, false],
    ['no records on a later page', 3, 10, 0, 0, false, false],
  ])(
    'should handle %s',
    (_case, page, limit, total, totalPages, hasNextPage, hasPreviousPage) => {
      expect(buildPagination(page, limit, total)).toMatchObject({
        totalPages,
        hasNextPage,
        hasPreviousPage,
      });
    },
  );
});
