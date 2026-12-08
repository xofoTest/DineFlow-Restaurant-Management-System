import pg from 'pg';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('DATABASE_URL is not set. Configure the PostgreSQL connection in your environment or local .env file.');
}

export const pool = new pg.Pool({ connectionString });

export function explainConnectionError(error) {
  if (error?.message?.includes('SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string')) {
    return 'PostgreSQL requires password authentication, but DATABASE_URL has no password. Set it to postgresql://USER:URL_ENCODED_PASSWORD@HOST:5432/DATABASE (percent-encode special characters in the password), then rerun the migration.';
  }
  return error?.message || 'Unknown PostgreSQL connection error.';
}
