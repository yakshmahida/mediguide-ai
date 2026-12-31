import { Router, Request, Response } from 'express';
import {
  findUserByIdentifier,
  findUserById,
  getAllUsers,
  createUser,
  updateUserPassword,
  updateUserRole as serviceUpdateUserRole,
  updateUserStatus as serviceUpdateUserStatus,
  updateUserLanguage,
  verifyUserPassword,
  checkAccountLockout,
  recordFailedLogin,
  resetFailedLogins,
  getCanonicalLockoutKey,
  checkOtpRateLimit,
  revertOtpRateLimit,
  generateAndStoreOtp,
  verifyOtpAndIssueResetToken,
  validateResetToken,
  consumeResetToken,
  UserRole,
} from '../services/authService';
import {
  authenticateUser,
  optionalAuthenticateUser,
  requireRole,
  generateToken,
  revokeUserTokens,
  clearUserTokenRevocation,
  isAuthorizedSystemAdmin,
  AuthUser,
} from '../middleware/auth';
import { sendOtpEmail } from '../services/emailService';
import { logAuditEvent } from '../services/auditService';

const router = Router();

// 1. POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { emailOrUsername, email, username, identifier: rawIdentifier, password } = req.body;

    if (typeof password !== 'string') {
      return res.status(400).json({ error: 'Password must be a valid string' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password exceeds maximum length limit of 128 characters' });
    }

    const rawId = rawIdentifier || emailOrUsername || email || username || '';
    if (typeof rawId !== 'string') {
      return res.status(400).json({ error: 'Invalid username/email format' });
    }

    const identifier = rawId.trim();
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Email/Username and password are required' });
    }
    if (identifier.length > 254) {
      return res.status(400).json({ error: 'Identifier exceeds maximum allowed length' });
    }

    const user = await findUserByIdentifier(identifier);
    const lockoutKey = getCanonicalLockoutKey(identifier, user);

    const lockoutStatus = checkAccountLockout(lockoutKey);
    if (lockoutStatus.isLocked) {
      return res.status(429).json({
        error: `Account temporarily locked due to consecutive failed login attempts. Too many failed attempts. Please try again in ${lockoutStatus.waitMinutes} minute(s) or reset your password.`,
      });
    }

    if (!user) {
      const { remaining, isLocked } = recordFailedLogin(lockoutKey, identifier);
      return res.status(401).json({
        error: isLocked
          ? 'Invalid email or password. Account locked for 15 minutes.'
          : `Invalid email or password. ${remaining} attempts remaining before temporary lockout.`,
      });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ error: 'Your account has been suspended. Please contact hospital administration.' });
    }

    const isMatch = await verifyUserPassword(user, password);
    if (!isMatch) {
      const { remaining, isLocked } = recordFailedLogin(lockoutKey, identifier);
      await logAuditEvent({
        userId: user.id,
        userName: user.name,
        userRole: user.role,
        action: 'AUTH_LOGIN_FAILED',
        patientId: user.patientId || 'SYSTEM',
        details: `Failed login attempt for ${user.email}`,
      });
      return res.status(401).json({
        error: isLocked
          ? 'Invalid email or password. Account locked for 15 minutes.'
          : `Invalid email or password. ${remaining} attempts remaining before temporary lockout.`,
      });
    }

    resetFailedLogins(user, identifier);
    clearUserTokenRevocation(user.id);

    // Enforce exclusive admin email on login
    const effectiveRole: UserRole =
      user.role === 'admin' && !isAuthorizedSystemAdmin(user.email)
        ? 'patient'
        : user.role;

    const authPayload: AuthUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      role: effectiveRole,
      patientId: user.patientId,
      doctorId: user.doctorId,
      department: user.department,
      phone: user.phone,
    };

    const token = generateToken(authPayload);
    const redirectUrl =
      effectiveRole === 'doctor' ? '/doctor' :
      effectiveRole === 'admin' ? '/admin' :
      '/assistant';

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'AUTH_LOGIN_SUCCESS',
      patientId: user.patientId || 'SYSTEM',
      details: `User signed in (${user.role})`,
    });

    return res.json({
      success: true,
      token,
      user: authPayload,
      redirectUrl,
      message: `Welcome back, ${user.name}!`,
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ error: 'Login failed due to server error' });
  }
});

// 2. POST /api/auth/register — Always creates patient accounts on public signup
router.post('/register', async (req: Request, res: Response) => {
  try {
    const { name, email, username, password, role, age, gender, phone, department } = req.body;

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Valid full name is required' });
    }
    if (name.trim().length > 100) {
      return res.status(400).json({ error: 'Name cannot exceed 100 characters' });
    }
    if (!email || typeof email !== 'string' || !email.trim()) {
      return res.status(400).json({ error: 'Valid email is required' });
    }
    if (email.trim().length > 254) {
      return res.status(400).json({ error: 'Email cannot exceed 254 characters' });
    }
    if (!password || typeof password !== 'string') {
      return res.status(400).json({ error: 'Password is required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters long' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password cannot exceed 128 characters' });
    }

    // Prevent privilege escalation on public registration (admin accounts can only be created by an admin)
    const assignedRole: UserRole = role === 'doctor' ? 'doctor' : 'patient';

    if (role === 'admin' && !isAuthorizedSystemAdmin(email)) {
      return res.status(403).json({ error: 'System Admin role is restricted exclusively to the authorized hospital administrator email.' });
    }

    const newUser = await createUser({
      name: name.trim(),
      email: email.trim(),
      username: username ? username.trim() : undefined,
      password,
      role: assignedRole,
      age: age && !isNaN(Number(age)) ? Math.min(130, Math.max(0, Number(age))) : 30,
      gender: typeof gender === 'string' ? gender.slice(0, 30) : 'Other',
      phone: typeof phone === 'string' ? phone.trim().slice(0, 20) : '+91 98765 00000',
      department: typeof department === 'string' ? department.trim().slice(0, 50) : (assignedRole === 'doctor' ? 'General Medicine' : undefined),
    });

    const authPayload: AuthUser = {
      id: newUser.id,
      name: newUser.name,
      email: newUser.email,
      role: newUser.role,
      patientId: newUser.patientId,
      doctorId: newUser.doctorId,
      department: newUser.department,
      phone: newUser.phone,
    };

    const token = generateToken(authPayload);
    const redirectUrl = assignedRole === 'doctor' ? '/doctor' : '/assistant';

    await logAuditEvent({
      userId: newUser.id,
      userName: newUser.name,
      userRole: newUser.role,
      action: 'AUTH_REGISTER',
      patientId: newUser.patientId || 'SYSTEM',
      details: `New ${newUser.role} account registered: ${newUser.email}`,
    });

    return res.status(201).json({
      success: true,
      token,
      user: authPayload,
      redirectUrl,
      message: `Account created successfully. Welcome, ${newUser.name}!`,
    });
  } catch (error: any) {
    if (error.message?.includes('already exists')) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Registration error:', error);
    return res.status(500).json({ error: 'Registration failed due to server error' });
  }
});

// 3. POST /api/auth/forgot-password
router.post('/forgot-password', async (req: Request, res: Response) => {
  try {
    const { email } = req.body;
    if (!email || typeof email !== 'string') {
      return res.status(400).json({ error: 'Registered email address is required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    if (cleanEmail.length > 254) {
      return res.status(400).json({ error: 'Email exceeds maximum length' });
    }

    const rateLimit = checkOtpRateLimit(cleanEmail);
    if (!rateLimit.allowed) {
      return res.status(429).json({ error: rateLimit.error });
    }

    const user = await findUserByIdentifier(cleanEmail);
    if (!user) {
      return res.json({
        success: true,
        message: 'If an account exists with this email, a verification code has been dispatched.',
        provider: 'none',
      });
    }

    const rawOtp = generateAndStoreOtp(cleanEmail);
    const emailResult = await sendOtpEmail(cleanEmail, rawOtp, user.name);

    if (!emailResult.success) {
      revertOtpRateLimit(cleanEmail);
      return res.status(502).json({
        error: `Email delivery failed: ${emailResult.error}. Please configure RESEND_API_KEY or SMTP in server/.env.`,
      });
    }

    return res.json({
      success: true,
      message: 'Verification code has been dispatched to your email.',
      provider: emailResult.provider,
      messageId: emailResult.messageId,
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ error: 'Failed to process password recovery request' });
  }
});

// 4. POST /api/auth/verify-otp
router.post('/verify-otp', (req: Request, res: Response) => {
  try {
    const { email, otp } = req.body;
    if (!email || !otp || typeof email !== 'string' || typeof otp !== 'string') {
      return res.status(400).json({ error: 'Email and 6-digit verification code are required' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otp.trim();
    if (cleanOtp.length !== 6 || !/^\d{6}$/.test(cleanOtp)) {
      return res.status(400).json({ error: 'Verification code must be exactly 6 numeric digits' });
    }

    const result = verifyOtpAndIssueResetToken(cleanEmail, cleanOtp);
    if (!result.success) {
      const status = result.attemptsRemaining === 0 ? 429 : 400;
      return res.status(status).json({ error: result.error });
    }

    return res.json({
      success: true,
      resetToken: result.resetToken,
      message: 'Verification code confirmed. You may now create a new password.',
    });
  } catch (error) {
    console.error('Verify OTP error:', error);
    return res.status(500).json({ error: 'Failed to verify code' });
  }
});

// 5. POST /api/auth/reset-password
router.post('/reset-password', async (req: Request, res: Response) => {
  try {
    const { resetToken, email, newPassword, confirmPassword } = req.body;

    if (!resetToken || !email || !newPassword || typeof resetToken !== 'string' || typeof email !== 'string' || typeof newPassword !== 'string') {
      return res.status(400).json({ error: 'Reset token, email, and new password are required' });
    }
    if (confirmPassword && newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'New password and confirm password do not match' });
    }
    if (newPassword.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters in length' });
    }
    if (newPassword.length > 128) {
      return res.status(400).json({ error: 'Password cannot exceed 128 characters in length' });
    }

    const cleanEmail = email.trim().toLowerCase();
    const tokenValidation = validateResetToken(resetToken, cleanEmail);
    if (!tokenValidation.valid) {
      return res.status(400).json({ error: tokenValidation.error });
    }

    const user = await findUserByIdentifier(cleanEmail);
    if (!user) {
      return res.status(404).json({ error: 'User account not found' });
    }

    await updateUserPassword(user.id, newPassword);
    revokeUserTokens(user.id);
    consumeResetToken(resetToken, cleanEmail);

    await logAuditEvent({
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      action: 'AUTH_PASSWORD_RESET',
      patientId: user.patientId || 'SYSTEM',
      details: 'Password updated via verified OTP recovery flow',
    });

    return res.json({
      success: true,
      message: 'Password updated successfully. Please log in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ error: 'Failed to update password' });
  }
});

// 6. POST /api/auth/logout
router.post('/logout', optionalAuthenticateUser, async (req: Request, res: Response) => {
  if (req.user) {
    revokeUserTokens(req.user.id);
    await logAuditEvent({
      userId: req.user.id,
      userName: req.user.name,
      userRole: req.user.role,
      action: 'AUTH_LOGOUT',
      patientId: req.user.patientId || 'SYSTEM',
      details: 'User logged out and session revoked',
    });
  }
  return res.json({
    success: true,
    message: 'User logged out and session revoked successfully.',
  });
});

// 7. GET /api/auth/me
router.get('/me', authenticateUser, async (req: Request, res: Response) => {
  try {
    const user = await findUserById(req.user?.id || '');
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        username: user.username,
        role: user.role,
        patientId: user.patientId,
        doctorId: user.doctorId,
        department: user.department,
        status: user.status,
        age: user.age,
        gender: user.gender,
        phone: user.phone,
        preferred_language: user.preferred_language,
      },
    });
  } catch (error) {
    console.error('Get /me error:', error);
    return res.status(500).json({ error: 'Failed to retrieve user profile' });
  }
});

// 8. GET /api/auth/users (Admin Only)
router.get('/users', authenticateUser, requireRole(['admin']), async (_req: Request, res: Response) => {
  try {
    const allUsers = await getAllUsers();
    const safeUsers = allUsers.map(u => ({
      id: u.id,
      name: u.name,
      email: u.email,
      username: u.username,
      role: u.role,
      patientId: u.patientId,
      doctorId: u.doctorId,
      department: u.department,
      status: u.status || 'active',
      age: u.age,
      gender: u.gender,
      createdAt: u.createdAt,
    }));

    return res.json({ users: safeUsers, total: safeUsers.length });
  } catch (error) {
    console.error('List users error:', error);
    return res.status(500).json({ error: 'Failed to list users' });
  }
});

// 9. PATCH /api/auth/users/:id/role (Admin Only)
router.patch('/users/:id/role', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { role } = req.body;
    if (!['patient', 'doctor', 'admin'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role specified' });
    }

    const target = await findUserById(req.params.id);
    if (!target) {
      return res.status(404).json({ error: 'User not found' });
    }
    if (role === 'admin' && !isAuthorizedSystemAdmin(target.email)) {
      return res.status(403).json({ error: 'System Admin role is restricted exclusively to the authorized hospital administrator email.' });
    }
    if (isAuthorizedSystemAdmin(target.email) && role !== 'admin') {
      return res.status(403).json({ error: 'Cannot remove System Admin role from the primary administrator account.' });
    }

    const updatedUser = await serviceUpdateUserRole(req.params.id, role as UserRole);
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    revokeUserTokens(updatedUser.id);

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_USER_ROLE_UPDATED',
      patientId: updatedUser.patientId || 'SYSTEM',
      details: `Updated role for ${updatedUser.email} to ${role}`,
    });

    return res.json({
      success: true,
      message: `Role for ${updatedUser.name} updated to '${role}'. Prior active sessions invalidated.`,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
      },
    });
  } catch (error) {
    console.error('Update user role error:', error);
    return res.status(500).json({ error: 'Failed to update user role' });
  }
});

// 9b. PATCH /api/auth/users/:id/status (Admin Only)
router.patch('/users/:id/status', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { status } = req.body;
    if (!['active', 'suspended', 'inactive'].includes(status)) {
      return res.status(400).json({ error: 'Invalid account status specified' });
    }

    const updatedUser = await serviceUpdateUserStatus(req.params.id, status);
    if (!updatedUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    if (status !== 'active') {
      revokeUserTokens(updatedUser.id);
    }

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_USER_STATUS_UPDATED',
      patientId: updatedUser.patientId || 'SYSTEM',
      details: `Updated status for ${updatedUser.email} to ${status}`,
    });

    return res.json({
      success: true,
      message: `Account status for ${updatedUser.name} updated to '${status}'.`,
      user: {
        id: updatedUser.id,
        name: updatedUser.name,
        email: updatedUser.email,
        role: updatedUser.role,
        status: updatedUser.status,
      },
    });
  } catch (error) {
    console.error('Update user status error:', error);
    return res.status(500).json({ error: 'Failed to update account status' });
  }
});

// 10. POST /api/auth/users (Admin Only)
router.post('/users', authenticateUser, requireRole(['admin']), async (req: Request, res: Response) => {
  try {
    const { name, email, username, password, role = 'doctor', department, doctorId, room } = req.body;
    if (!name || !email || !password || typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Name, email, and password are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters in length' });
    }
    if (password.length > 128) {
      return res.status(400).json({ error: 'Password cannot exceed 128 characters in length' });
    }

    if (role === 'admin' && !isAuthorizedSystemAdmin(email)) {
      return res.status(403).json({ error: 'System Admin role is restricted exclusively to the authorized hospital administrator email.' });
    }

    const newUser = await createUser({
      name: name.trim().slice(0, 100),
      email: email.trim().toLowerCase().slice(0, 254),
      username: username ? username.trim().slice(0, 50) : undefined,
      password,
      role: role as UserRole,
      doctorId: doctorId || (role === 'doctor' ? `dr_${name.toLowerCase().replace(/[^a-z0-9]/g, '_')}` : undefined),
      department: typeof department === 'string' ? department.trim().slice(0, 50) : 'General Medicine',
      room: typeof room === 'string' ? room.trim().slice(0, 20) : '101',
    });

    await logAuditEvent({
      userId: req.user!.id,
      userName: req.user!.name,
      userRole: req.user!.role,
      action: 'ADMIN_USER_CREATED',
      patientId: newUser.patientId || 'SYSTEM',
      details: `Admin created ${role} account for ${newUser.email}`,
    });

    return res.status(201).json({
      success: true,
      message: `New ${role} account created for ${name}.`,
      user: {
        id: newUser.id,
        name: newUser.name,
        email: newUser.email,
        role: newUser.role,
        doctorId: newUser.doctorId,
        department: newUser.department,
      },
    });
  } catch (error: any) {
    if (error.message?.includes('already exists')) {
      return res.status(400).json({ error: error.message });
    }
    console.error('Admin create user error:', error);
    return res.status(500).json({ error: 'Failed to create user' });
  }
});

// 11. PATCH /api/auth/me/language
router.patch('/me/language', authenticateUser, async (req: Request, res: Response) => {
  try {
    const { language } = req.body;
    if (!language || typeof language !== 'string' || language.length > 10) {
      return res.status(400).json({ error: 'Valid language code is required' });
    }
    if (!req.user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const success = await updateUserLanguage(req.user.id, language);
    if (!success) {
      return res.status(404).json({ error: 'User not found' });
    }

    return res.json({
      success: true,
      preferred_language: language.toLowerCase(),
    });
  } catch (error) {
    console.error('Update language error:', error);
    return res.status(500).json({ error: 'Failed to update language preference' });
  }
});

export default router;
