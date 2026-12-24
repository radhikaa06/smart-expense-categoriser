const { neonAddresses } = require('../scripts/lib/neonAddress');

// Made-up addresses
const direct = 'postgresql://user:pw@ep-cool-1.ap-southeast-1.aws.neon.tech/db?sslmode=require';
const pooled = direct.replace('ep-cool-1', 'ep-cool-1-pooler');

test('both addresses come from either one, or from the psql command', () => {
  const expected = {
    pooled: `${pooled}&connect_timeout=15`,
    direct: `${direct}&connect_timeout=15`,
  };
  expect(neonAddresses(direct)).toEqual(expected);
  expect(neonAddresses(pooled)).toEqual(expected);
  expect(neonAddresses(`psql '${pooled}'`)).toEqual(expected);
});

test('wrong input is refused without repeating it in the message', () => {
  for (const wrong of ['', 'hello', 'postgresql://user:secret@localhost/db', direct.replace(':pw', ':****')]) {
    expect(() => neonAddresses(wrong)).toThrow();
  }
  try {
    neonAddresses('postgresql://user:secret@localhost/db');
  } catch (error) {
    expect(error.message).not.toContain('secret');
  }
});
