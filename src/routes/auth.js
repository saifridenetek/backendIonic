const express = require('express');
const User = require('../models/User');
const { generateToken } = require('../middleware/auth');
const { asyncHandler, AppError, validateEmail } = require('../middleware/errorHandler');
const rateLimit = require('express-rate-limit');

const router = express.Router();

// Rate limiting pour les routes d'authentification
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Maximum 5 tentatives par IP
  message: {
    success: false,
    message: 'Trop de tentatives de connexion. Réessayez dans 15 minutes.'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Rate limiting pour l'inscription
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 heure
  max: 3, // Maximum 3 inscriptions par IP par heure
  message: {
    success: false,
    message: 'Trop d\'inscriptions depuis cette IP. Réessayez dans 1 heure.'
  }
});

// @desc    Inscription d'un nouvel utilisateur
// @route   POST /api/auth/register
// @access  Public
const register = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    role,
    phone,
    specialization,
    licenseNumber,
    dateOfBirth,
    gender,
    address,
    emergencyContact
  } = req.body;

  // Validation des champs requis
  if (!name || !email || !password) {
    throw new AppError('Nom, email et mot de passe sont requis', 400);
  }

  // Validation de l'email
  validateEmail(email);

  // Validation du mot de passe
  if (password.length < 6) {
    throw new AppError('Le mot de passe doit contenir au moins 6 caractères', 400);
  }

  // Vérifier si l'utilisateur existe déjà
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new AppError('Un utilisateur avec cet email existe déjà', 400);
  }

  // Validation spécifique selon le rôle
  if (role === 'doctor' && (!specialization || !licenseNumber)) {
    throw new AppError('Spécialisation et numéro de licence requis pour les médecins', 400);
  }

  if (role === 'patient' && (!dateOfBirth || !gender)) {
    throw new AppError('Date de naissance et sexe requis pour les patients', 400);
  }

  // Créer l'utilisateur
  const userData = {
    name: name.trim(),
    email: email.toLowerCase(),
    password,
    role: role || 'patient',
    phone
  };

  // Ajouter les champs spécifiques selon le rôle
  if (role === 'doctor') {
    userData.specialization = specialization;
    userData.licenseNumber = licenseNumber;
  }

  if (role === 'patient') {
    userData.dateOfBirth = new Date(dateOfBirth);
    userData.gender = gender;
    if (address) userData.address = address;
    if (emergencyContact) userData.emergencyContact = emergencyContact;
  }

  const user = await User.create(userData);

  // Générer le token
  const token = generateToken(user._id);

  res.status(201).json({
    success: true,
    message: 'Inscription réussie',
    token,
    user: user.getPublicProfile()
  });
});

// @desc    Connexion utilisateur
// @route   POST /api/auth/login
// @access  Public
const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  // Validation
  if (!email || !password) {
    throw new AppError('Email et mot de passe requis', 400);
  }

  // Trouver l'utilisateur et inclure le mot de passe pour la vérification
  const user = await User.findOne({ email: email.toLowerCase() }).select('+password');

  if (!user) {
    throw new AppError('Identifiants invalides', 401);
  }

  // Vérifier si le compte est actif
  if (!user.isActive) {
    throw new AppError('Compte désactivé. Contactez l\'administrateur.', 401);
  }

  // Vérifier le mot de passe
  const isPasswordCorrect = await user.matchPassword(password);

  if (!isPasswordCorrect) {
    throw new AppError('Identifiants invalides', 401);
  }

  // Mettre à jour la dernière connexion
  user.lastLogin = new Date();
  await user.save({ validateBeforeSave: false });

  // Générer le token
  const token = generateToken(user._id);

  res.json({
    success: true,
    message: 'Connexion réussie',
    token,
    user: user.getPublicProfile()
  });
});

// @desc    Obtenir le profil de l'utilisateur connecté
// @route   GET /api/auth/me
// @access  Private
const getMe = asyncHandler(async (req, res) => {
  // req.user est défini par le middleware protect
  const user = await User.findById(req.user._id);

  res.json({
    success: true,
    user: user.getPublicProfile()
  });
});

// @desc    Mettre à jour le profil de l'utilisateur connecté
// @route   PUT /api/auth/me
// @access  Private
const updateProfile = asyncHandler(async (req, res) => {
  const fieldsToUpdate = {};
  
  // Champs autorisés à la mise à jour
  const allowedFields = [
    'name', 'phone', 'address', 'emergencyContact', 
    'specialization', 'avatar'
  ];

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      fieldsToUpdate[field] = req.body[field];
    }
  });

  // Interdire la modification de l'email et du rôle via cette route
  if (req.body.email) {
    throw new AppError('L\'email ne peut pas être modifié via cette route', 400);
  }

  if (req.body.role) {
    throw new AppError('Le rôle ne peut pas être modifié via cette route', 400);
  }

  const user = await User.findByIdAndUpdate(
    req.user._id,
    fieldsToUpdate,
    {
      new: true,
      runValidators: true
    }
  );

  res.json({
    success: true,
    message: 'Profil mis à jour avec succès',
    user: user.getPublicProfile()
  });
});

// @desc    Changer le mot de passe
// @route   PUT /api/auth/change-password
// @access  Private
const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  if (!currentPassword || !newPassword) {
    throw new AppError('Mot de passe actuel et nouveau mot de passe requis', 400);
  }

  // Validation du nouveau mot de passe
  if (newPassword.length < 6) {
    throw new AppError('Le nouveau mot de passe doit contenir au moins 6 caractères', 400);
  }

  // Récupérer l'utilisateur avec le mot de passe
  const user = await User.findById(req.user._id).select('+password');

  // Vérifier le mot de passe actuel
  const isCurrentPasswordCorrect = await user.matchPassword(currentPassword);

  if (!isCurrentPasswordCorrect) {
    throw new AppError('Mot de passe actuel incorrect', 401);
  }

  // Mettre à jour le mot de passe
  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Mot de passe modifié avec succès'
  });
});

// @desc    Déconnexion (côté client principalement)
// @route   POST /api/auth/logout
// @access  Private
const logout = asyncHandler(async (req, res) => {
  // En JWT, la déconnexion se fait principalement côté client
  // On peut ici enregistrer l'événement de déconnexion
  
  res.json({
    success: true,
    message: 'Déconnexion réussie'
  });
});

// @desc    Désactiver le compte
// @route   DELETE /api/auth/deactivate
// @access  Private
const deactivateAccount = asyncHandler(async (req, res) => {
  const { password } = req.body;

  if (!password) {
    throw new AppError('Mot de passe requis pour désactiver le compte', 400);
  }

  // Récupérer l'utilisateur avec le mot de passe
  const user = await User.findById(req.user._id).select('+password');

  // Vérifier le mot de passe
  const isPasswordCorrect = await user.matchPassword(password);

  if (!isPasswordCorrect) {
    throw new AppError('Mot de passe incorrect', 401);
  }

  // Désactiver le compte
  user.isActive = false;
  await user.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Compte désactivé avec succès'
  });
});

// Appliquer les middlewares de rate limiting
router.post('/register', registerLimiter, register);
router.post('/login', authLimiter, login);

// Routes protégées
const { protect } = require('../middleware/auth');
router.get('/me', protect, getMe);
router.put('/me', protect, updateProfile);
router.put('/change-password', protect, changePassword);
router.post('/logout', protect, logout);
router.delete('/deactivate', protect, deactivateAccount);

module.exports = router;