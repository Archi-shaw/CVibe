const { z } = require('./common');

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const password = z.string().min(8, 'Password must be at least 8 characters').max(128).refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must include at least one letter and one number');

module.exports = {
  register: z.object({ name: z.string().trim().min(1, 'Name is required').max(100), email, password, accountType: z.enum(['user', 'recruiter']).optional().default('user'), company: z.string().max(120).optional().default('') }),
  login: z.object({ email, password: z.string().min(1, 'Password is required').max(128) }),
  forgot: z.object({ email }),
  reset: z.object({ token: z.string().length(64), password }),
  changePassword: z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }),
  deleteAccount: z.object({ password: z.string().min(1).max(128), confirm: z.literal('DELETE') }),
};
