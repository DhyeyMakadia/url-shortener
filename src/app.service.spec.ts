import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { ServiceUnavailableException } from '@nestjs/common';
import { AppService } from './app.service.js';

const mockFn = () => jest.fn<(...args: any[]) => any>();

describe('AppService', () => {
  const build = mockFn();
  const returnsRow = mockFn();
  const sql = mockFn();
  const query = mockFn();
  const prisma = { db: { raw: { sql }, query } };

  let service: AppService;

  beforeEach(() => {
    jest.resetAllMocks();
    sql.mockReturnValue({ returnsRow });
    returnsRow.mockReturnValue({ build });
    build.mockReturnValue('query');
    service = new AppService(prisma as never);
  });

  it('should report a connected database', async () => {
    query.mockResolvedValue([{ result: 1 }]);

    await expect(service.checkHealth()).resolves.toEqual({
      status: 'ok',
      database: 'connected',
    });
    expect(returnsRow).toHaveBeenCalledWith({ result: 'pg/int4@1' });
    expect(query).toHaveBeenCalledWith('query');
  });

  it('should throw when the database is unavailable', async () => {
    query.mockRejectedValue(new Error('down'));

    await expect(service.checkHealth()).rejects.toThrow(
      ServiceUnavailableException,
    );
  });
});
