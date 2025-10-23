const express = require('express');
const User = require('../models/User');
const { staffOnly, authorize, checkPatientAccess } = require('../middleware/auth');
const { asyncHandler, AppError, validateObjectId, validateEmail, validatePhone } = require('../middleware/errorHandler');

const router = express.Router();

// @desc    Obtenir tous les patients
// @route   GET /api/patients
// @access  Private (Staff)
const getPatients = asyncHandler(async (req, res) => {
  const { 
    search, 
    gender, 
    isActive, 
    page = 1, 
    limit = 20,
    sortBy = 'name'
  } = req.query;

  const filter = { role: 'patient' };

  // Filtres
  if (gender) {
    filter.gender = gender;
  }

  if (isActive !== undefined) {
    filter.isActive = isActive === 'true';
  }

  if (search) {
    filter.$or = [
      { name: { $regex: search, $options: 'i' } },
      { email: { $regex: search, $options: 'i' } },
      { phone: { $regex: search, $options: 'i' } }
    ];
  }

  // Pagination et tri
  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: {}
  };

  // Définir le tri
  switch (sortBy) {
    case 'name':
      options.sort = { name: 1 };
      break;
    case 'age':
      options.sort = { dateOfBirth: -1 };
      break;
    case 'recent':
      options.sort = { createdAt: -1 };
      break;
    default:
      options.sort = { name: 1 };
  }

  const patients = await User.find(filter)
    .select('-password')
    .sort(options.sort)
    .limit(options.limit * 1)
    .skip((options.page - 1) * options.limit);

  const total = await User.countDocuments(filter);

  res.json({
    success: true,
    count: patients.length,
    total,
    currentPage: options.page,
    totalPages: Math.ceil(total / options.limit),
    patients
  });
});

// @desc    Obtenir un patient par ID
// @route   GET /api/patients/:id
// @access  Private (Staff + Patient lui-même)
const getPatientById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID patient');

  const patient = await User.findOne({ _id: id, role: 'patient' })
    .select('-password');

  if (!patient) {
    throw new AppError('Patient introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && id !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  res.json({
    success: true,
    patient: patient.getPublicProfile()
  });
});

// @desc    Créer un nouveau patient
// @route   POST /api/patients
// @access  Private (Staff)
const createPatient = asyncHandler(async (req, res) => {
  const {
    name,
    email,
    password,
    phone,
    dateOfBirth,
    gender,
    address,
    emergencyContact,
    isActive = true
  } = req.body;

  // Validation des champs requis
  if (!name || !email || !password || !dateOfBirth || !gender) {
    throw new AppError('Nom, email, mot de passe, date de naissance et sexe sont requis', 400);
  }

  validateEmail(email);

  if (phone) {
    validatePhone(phone);
  }

  // Vérifier si l'email existe déjà
  const existingUser = await User.findOne({ email: email.toLowerCase() });
  if (existingUser) {
    throw new AppError('Un utilisateur avec cet email existe déjà', 400);
  }

  // Validation de la date de naissance
  const birthDate = new Date(dateOfBirth);
  const today = new Date();
  const age = Math.floor((today - birthDate) / (365.25 * 24 * 60 * 60 * 1000));

  if (age < 0 || age > 150) {
    throw new AppError('Date de naissance invalide', 400);
  }

  const patientData = {
    name: name.trim(),
    email: email.toLowerCase(),
    password,
    role: 'patient',
    phone,
    dateOfBirth: birthDate,
    gender,
    address,
    emergencyContact,
    isActive
  };

  const patient = await User.create(patientData);

  res.status(201).json({
    success: true,
    message: 'Patient créé avec succès',
    patient: patient.getPublicProfile()
  });
});

// @desc    Mettre à jour un patient
// @route   PUT /api/patients/:id
// @access  Private (Staff + Patient lui-même)
const updatePatient = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID patient');

  const patient = await User.findOne({ _id: id, role: 'patient' });

  if (!patient) {
    throw new AppError('Patient introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && id !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  // Champs autorisés selon le rôle
  let allowedFields;
  
  if (userRole === 'patient') {
    // Le patient peut modifier ses informations personnelles
    allowedFields = ['name', 'phone', 'address', 'emergencyContact'];
  } else {
    // Le staff peut modifier plus de champs
    allowedFields = ['name', 'phone', 'address', 'emergencyContact', 'isActive', 'gender'];
  }

  const fieldsToUpdate = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      fieldsToUpdate[field] = req.body[field];
    }
  });

  // Validation du téléphone si modifié
  if (fieldsToUpdate.phone) {
    validatePhone(fieldsToUpdate.phone);
  }

  // Traitement spécial pour l'email (staff seulement)
  if (req.body.email && userRole !== 'patient') {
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

  const updatedPatient = await User.findByIdAndUpdate(
    id,
    fieldsToUpdate,
    {
      new: true,
      runValidators: true
    }
  );

  res.json({
    success: true,
    message: 'Patient mis à jour avec succès',
    patient: updatedPatient.getPublicProfile()
  });
});

// @desc    Supprimer un patient (désactivation)
// @route   DELETE /api/patients/:id
// @access  Private (Admin seulement)
const deletePatient = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID patient');

  const patient = await User.findOne({ _id: id, role: 'patient' });

  if (!patient) {
    throw new AppError('Patient introuvable', 404);
  }

  // Vérifier qu'il n'y a pas de RDV futurs
  const Appointment = require('../models/Appointment');
  const futureAppointments = await Appointment.countDocuments({
    patient: id,
    date: { $gte: new Date() },
    status: { $in: ['scheduled', 'confirmed'] }
  });

  if (futureAppointments > 0) {
    throw new AppError(`Impossible de supprimer: ${futureAppointments} rendez-vous futurs`, 400);
  }

  // Désactiver au lieu de supprimer
  patient.isActive = false;
  await patient.save({ validateBeforeSave: false });

  res.json({
    success: true,
    message: 'Patient désactivé avec succès'
  });
});

// @desc    Obtenir l'historique médical d'un patient
// @route   GET /api/patients/:id/medical-history
// @access  Private (Staff + Patient lui-même + Médecins ayant eu des RDV)
const getPatientMedicalHistory = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID patient');

  const patient = await User.findOne({ _id: id, role: 'patient' })
    .select('-password');

  if (!patient) {
    throw new AppError('Patient introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && id !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  // Pour les médecins, vérifier qu'ils ont eu des RDV avec ce patient
  if (userRole === 'doctor') {
    const Appointment = require('../models/Appointment');
    const hasAppointment = await Appointment.findOne({
      patient: id,
      doctor: userId
    });

    if (!hasAppointment) {
      throw new AppError('Accès refusé - Aucun rendez-vous avec ce patient', 403);
    }
  }

  // Récupérer l'historique médical
  const Appointment = require('../models/Appointment');
  const Prescription = require('../models/Prescription');
  const Consultation = require('../models/Consultation');

  const [appointments, prescriptions, consultations] = await Promise.all([
    Appointment.find({ patient: id })
      .populate('doctor', 'name specialization')
      .sort({ date: -1 })
      .limit(20),
    
    Prescription.find({ patient: id })
      .populate('doctor', 'name specialization')
      .sort({ date: -1 })
      .limit(10),
    
    Consultation.find({ patient: id })
      .populate('doctor', 'name specialization')
      .sort({ date: -1 })
      .limit(10)
  ]);

  res.json({
    success: true,
    patient: patient.getPublicProfile(),
    medicalHistory: {
      appointments: {
        count: appointments.length,
        data: appointments
      },
      prescriptions: {
        count: prescriptions.length,
        data: prescriptions
      },
      consultations: {
        count: consultations.length,
        data: consultations
      }
    }
  });
});

// @desc    Rechercher des patients
// @route   GET /api/patients/search
// @access  Private (Staff)
const searchPatients = asyncHandler(async (req, res) => {
  const { q, limit = 10 } = req.query;

  if (!q || q.length < 2) {
    throw new AppError('Terme de recherche trop court (minimum 2 caractères)', 400);
  }

  const patients = await User.find({
    role: 'patient',
    isActive: true,
    $or: [
      { name: { $regex: q, $options: 'i' } },
      { email: { $regex: q, $options: 'i' } },
      { phone: { $regex: q, $options: 'i' } }
    ]
  })
  .select('name email phone dateOfBirth gender')
  .limit(parseInt(limit))
  .sort({ name: 1 });

  res.json({
    success: true,
    count: patients.length,
    patients
  });
});

// @desc    Obtenir les statistiques des patients
// @route   GET /api/patients/stats
// @access  Private (Staff)
const getPatientStats = asyncHandler(async (req, res) => {
  const stats = await User.aggregate([
    { $match: { role: 'patient' } },
    {
      $group: {
        _id: '$gender',
        count: { $sum: 1 },
        active: {
          $sum: { $cond: [{ $eq: ['$isActive', true] }, 1, 0] }
        }
      }
    }
  ]);

  const totalPatients = await User.countDocuments({ role: 'patient' });
  const activePatients = await User.countDocuments({ role: 'patient', isActive: true });
  
  const newPatients = await User.countDocuments({
    role: 'patient',
    createdAt: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
  });

  // Statistiques par âge
  const ageStats = await User.aggregate([
    { $match: { role: 'patient', isActive: true } },
    {
      $addFields: {
        age: {
          $floor: {
            $divide: [
              { $subtract: [new Date(), '$dateOfBirth'] },
              365.25 * 24 * 60 * 60 * 1000
            ]
          }
        }
      }
    },
    {
      $group: {
        _id: {
          $switch: {
            branches: [
              { case: { $lt: ['$age', 18] }, then: '0-17' },
              { case: { $lt: ['$age', 30] }, then: '18-29' },
              { case: { $lt: ['$age', 50] }, then: '30-49' },
              { case: { $lt: ['$age', 70] }, then: '50-69' },
              { case: { $gte: ['$age', 70] }, then: '70+' }
            ],
            default: 'Non défini'
          }
        },
        count: { $sum: 1 }
      }
    },
    { $sort: { _id: 1 } }
  ]);

  res.json({
    success: true,
    stats: {
      total: totalPatients,
      active: activePatients,
      inactive: totalPatients - activePatients,
      newThisMonth: newPatients,
      byGender: stats,
      byAge: ageStats
    }
  });
});

// Routes
router.get('/', staffOnly, getPatients);
router.get('/search', staffOnly, searchPatients);
router.get('/stats', staffOnly, getPatientStats);
router.get('/:id', getPatientById);
router.get('/:id/medical-history', getPatientMedicalHistory);
router.post('/', staffOnly, createPatient);
router.put('/:id', updatePatient);
router.delete('/:id', authorize('admin'), deletePatient);

module.exports = router;