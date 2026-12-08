import jwt from 'jsonwebtoken';
const secret = process.env.JWT_SECRET,
  role = process.argv[2],
  subject = process.argv[3];
if (
  !secret ||
  Buffer.byteLength(secret) < 32 ||
  !['admin', 'operator', 'auditor'].includes(role) ||
  !subject
)
  throw Error('Set JWT_SECRET (32+ bytes), supply role and subject');
console.log(
  jwt.sign({ role }, secret, {
    algorithm: 'HS256',
    issuer: 'paygrid',
    audience: 'paygrid-api',
    subject,
    expiresIn: '1h',
  }),
);
