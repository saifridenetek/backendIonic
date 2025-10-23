const express = require('express');
const User = require('../models/User');
const { authorize, adminOnly, staffOnly } = require('../middleware/auth');
const { asyncHandler, AppError, validateObjectId, validateEmail } = require('../middleware/errorHandler');

const router = express.Router();

// @desc    Obtenir tous les utilisateurs
// @route   GET /api/users
// @access  Private (Admin/Staff)
const getUsers = asyncHandler(async (req, res) => {
  const { role, isActive, page = 1, limit = 10, search } = req.query;

  // Construire le filtre
  const filter = {};
  
  if (role) {
    filter.role = role;
  }
  
  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  }

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } }
    ];
  }

  // Pagination
  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { createdAt: -1 },
    select: '-password'
  };

  const users = await User.find(filter)
    .select('-password')
    .sort(options.sort)
    .limit(options.limit * 1)
    .skip((options.page - 1) * options.limit);

  const total = await User.countDocuments(filter);

  res.json({
    success: true,
    count: users.length,
    total,
    currentPage: options.page,
    totalPages: Math.ceil(total / options.limit),
    users
  });
});

// @desc    Obtenir un utilisateur par ID
// @route   GET /api/users/:id
// @access  Private (Admin/Staff)
const getUserById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID utilisateur');

  const user = await User.findById(id).select('-password');

  if (!user) {
    throw new AppError('Utilisateur introuvable', 404);
  }

  res.json({
    success: true,
    user: user.getPublicProfile()
  });
});

// @desc    Créer un nouvel utilisateur
// @route   POST /api/users
// @access  Private (Admin)
const createUser = asyncHandler(async (req, res) => {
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
    emergencyContact,
    isActive = true
  } = req.body;

  // Validation des champs requis
  if (!name || !email || !password || !role) {
    throw new AppError('Nom, email, mot de passe et rôle sont requis', 400);
  }

  validateEmail(email);

  // Vérifier si l'email existe déjà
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
    role,
    phone,
    isActive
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

  res.status(201).json({
    success: true,
    message: 'Utilisateur créé avec succès',
    user: user.getPublicProfile()
  });
});

// @desc    Mettre à jour un utilisateur
// @route   PUT /api/users/:id
// @access  Private (Admin)
const updateUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID utilisateur');

  const user = await User.findById(id);

  if (!user) {
    throw new AppError('Utilisateur introuvable', 404);
  }

  // Champs autorisés à la mise à jour par un admin
  const allowedFields = [
    'name', 'phone', 'address', 'emergencyContact', 
    'specialization', 'isActive', 'avatar'
  ];

  const fieldsToUpdate = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      fieldsToUpdate[field] = req.body[field];
    }
  });

  // Traitement spécial pour l'email (doit être unique)
  if (req.body.email && req.body.email !== user.email) {
    validateEmail(req.body.email);
    
    const existingUser = await User.findOne({ 
      email: req.body.email.toLowerCase(),
      _id: { $ne: id }
    });
    
    if (existingUser) {
      throw new AppError('Un utilisateur avec cet email existe déjà', 400);
    }
    
    fieldsToUpdate.email = req.body.email.toLowerCase();
  }

  const updatedUser = await User.findByIdAndUpdate(
    id,
    fieldsToUpdate,
    {
      new: true,
      runValidators: true
    }
  );

  res.json({
    success: true,
    message: 'Utilisateur mis à jour avec succès',
    user: updatedUser.getPublicProfile()
  });
});

// @desc    Supprimer un utilisateur
// @route   DELETE /api/users/:id
// @access  Private (Admin)
const deleteUser = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID utilisateur');

  const user = await User.findById(id);

  if (!user) {
    throw new AppError('Utilisateur introuvable', 404);
  }

  // Empêcher la suppression de son propre compte
  if (id === req.user._id.toString()) {
    throw new AppError('Vous ne pouvez pas supprimer votre propre compte', 400);
  }

  await User.findByIdAndDelete(id);

  res.json({
    success: true,
    message: 'Utilisateur supprimé avec succès'
  });
});

// @desc    Réinitialiser le mot de passe d'un utilisateur
// @route   PUT /api/users/:id/reset-password
// @access  Private (Admin)
const resetUserPassword = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { newPassword } = req.body;
  
  validateObjectId(id, 'ID utilisateur');

  if (!newPassword || newPassword.length < 6) {
    throw new AppError('Nouveau mot de passe requis (minimum 6 caractères)', 400);
  }

  const user = await User.findById(id);

  if (!user) {
    throw new AppError('Utilisateur introuvable', 404);
  }

  user.password = newPassword;
  await user.save();

  res.json({
    success: true,
    message: 'Mot de passe réinitialisé avec succès'
  });
});

// @desc    Obtenir les statistiques des utilisateurs
// @route   GET /api/users/stats
// @access  Private (Admin)
const getUserStats = asyncHandler(async (req, res) => {
  const stats = await User.aggregate([
    {
      $group: {
        _id: '$role',
        count: { $sum: 1 },
        active: {
          $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
        },
        inactive: {
          $sum: { $cond: [{ $eq: ['$isActive', false] }, 1, 0] }
        }
      }
    },
    {
      $sort: { _id: 1 }
    }
  ]);

  const totalUsers = await User.countDocuments();
  const activeUsers = await User.countDocuments({ isActive: true });
  const recentUsers = await User.countDocuments({
    createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
  });

  res.json({
    success: true,
    stats: {
      total: totalUsers,
      active: activeUsers,
      inactive: totalUsers - activeUsers,
      recentRegistrations: recentUsers,
      byRole: stats
    }
  });
});

// Routes
router.get('/', staffOnly, getUsers);
router.get('/stats', adminOnly, getUserStats);
router.get('/:id', staffOnly, getUserById);
router.post('/', adminOnly, createUser);
router.put('/:id', adminOnly, updateUser);
router.put('/:id/reset-password', adminOnly, resetUserPassword);
router.delete('/:id', adminOnly, deleteUser);

module.exports = router;