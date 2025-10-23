const express = require('express');
const Prescription = require('../models/Prescription');
const User = require('../models/User');
const { doctorOnly, authorize, checkPatientAccess } = require('../middleware/auth');
const { asyncHandler, AppError, validateObjectId } = require('../middleware/errorHandler');

const router = express.Router();

// @desc    Obtenir toutes les prescriptions
// @route   GET /api/prescriptions
// @access  Private
const getPrescriptions = asyncHandler(async (req, res) => {
  const { 
    patient, 
    doctor, 
    status, 
    fromDate, 
    toDate,
    page = 1, 
    limit = 20 
  } = req.query;

  const filter = {};
  const userRole = req.user.role;
  const userId = req.user._id;

  // Filtrage basé sur le rôle
  if (userRole === 'patient') {
    filter.patient = userId;
  } else if (userRole === 'doctor') {
    filter.doctor = userId;
  }
  // Admin et réceptionniste voient toutes les prescriptions

  // Filtres supplémentaires
  if (patient) {
    validateObjectId(patient, 'ID patient');
    filter.patient = patient;
  }

  if (doctor) {
    validateObjectId(doctor, 'ID médecin');
    filter.doctor = doctor;
  }

  if (status) {
    filter.status = status;
  }

  if (fromDate || toDate) {
    filter.date = {};
    if (fromDate) {
      filter.date.$gte = new Date(fromDate);
    }
    if (toDate) {
      filter.date.$lte = new Date(toDate);
    }
  }

  // Pagination
  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { date: -1 }
  };

  const prescriptions = await Prescription.find(filter)
    .populate('patient', 'name email phone dateOfBirth')
    .populate('doctor', 'name specialization')
    .populate('consultation', 'date reason')
    .sort(options.sort)
    .limit(options.limit * 1)
    .skip((options.page - 1) * options.limit);

  const total = await Prescription.countDocuments(filter);

  res.json({
    success: true,
    count: prescriptions.length,
    total,
    currentPage: options.page,
    totalPages: Math.ceil(total / options.limit),
    prescriptions
  });
});

// @desc    Obtenir une prescription par ID
// @route   GET /api/prescriptions/:id
// @access  Private
const getPrescriptionById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID prescription');

  const prescription = await Prescription.findById(id)
    .populate('patient', 'name email phone dateOfBirth address')
    .populate('doctor', 'name specialization licenseNumber phone')
    .populate('consultation', 'date reason primaryDiagnosis');

  if (!prescription) {
    throw new AppError('Prescription introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && prescription.patient._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  if (userRole === 'doctor' && prescription.doctor._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  res.json({
    success: true,
    prescription
  });
});

// @desc    Créer une nouvelle prescription
// @route   POST /api/prescriptions
// @access  Private (Médecins seulement)
const createPrescription = asyncHandler(async (req, res) => {
  const {
    patient,
    consultation,
    diagnosis,
    medications,
    notes,
    vitals,
    validUntil
  } = req.body;

  // Validation des champs requis
  if (!patient || !diagnosis || !medications || medications.length === 0) {
    throw new AppError('Patient, diagnostic et médicaments sont requis', 400);
  }

  validateObjectId(patient, 'ID patient');

  // Vérifier que le patient existe et est actif
  const patientExists = await User.findOne({ 
    _id: patient, 
    role: 'patient', 
    isActive: true 
  });
  
  if (!patientExists) {
    throw new AppError('Patient introuvable ou inactif', 404);
  }

  // Validation des médicaments
  if (!Array.isArray(medications)) {
    throw new AppError('Les médicaments doivent être un tableau', 400);
  }

  for (const med of medications) {
    if (!med.name || !med.dosage || !med.frequency || !med.duration) {
      throw new AppError('Chaque médicament doit avoir un nom, dosage, fréquence et durée', 400);
    }
  }

  // Vérifier la consultation si fournie
  if (consultation) {
    validateObjectId(consultation, 'ID consultation');
  }

  const prescriptionData = {
    patient,
    doctor: req.user._id, // Le médecin connecté
    diagnosis,
    medications,
    notes,
    vitals,
    consultation
  };

  // Ajouter la date de validité si fournie
  if (validUntil) {
    prescriptionData.validUntil = new Date(validUntil);
  }

  const prescription = await Prescription.create(prescriptionData);

  // Populate pour la réponse
  await prescription.populate('patient', 'name email phone');
  await prescription.populate('doctor', 'name specialization');

  res.status(201).json({
    success: true,
    message: 'Prescription créée avec succès',
    prescription
  });
});

// @desc    Mettre à jour une prescription
// @route   PUT /api/prescriptions/:id
// @access  Private (Médecin créateur seulement)
const updatePrescription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID prescription');

  const prescription = await Prescription.findById(id);

  if (!prescription) {
    throw new AppError('Prescription introuvable', 404);
  }

  // Seul le médecin qui a créé la prescription peut la modifier
  if (prescription.doctor.toString() !== req.user._id.toString()) {
    throw new AppError('Seul le médecin créateur peut modifier cette prescription', 403);
  }

  // Champs autorisés à la modification
  const allowedFields = ['diagnosis', 'medications', 'notes', 'vitals', 'status', 'validUntil'];
  const fieldsToUpdate = {};

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'validUntil' && req.body[field]) {
        fieldsToUpdate[field] = new Date(req.body[field]);
      } else {
        fieldsToUpdate[field] = req.body[field];
      }
    }
  });

  // Validation des médicaments si modifiés
  if (fieldsToUpdate.medications) {
    if (!Array.isArray(fieldsToUpdate.medications)) {
      throw new AppError('Les médicaments doivent être un tableau', 400);
    }

    for (const med of fieldsToUpdate.medications) {
      if (!med.name || !med.dosage || !med.frequency || !med.duration) {
        throw new AppError('Chaque médicament doit avoir un nom, dosage, fréquence et durée', 400);
      }
    }
  }

  const updatedPrescription = await Prescription.findByIdAndUpdate(
    id,
    fieldsToUpdate,
    {
      new: true,
      runValidators: true
    }
  ).populate('patient', 'name email phone')
   .populate('doctor', 'name specialization');

  res.json({
    success: true,
    message: 'Prescription mise à jour avec succès',
    prescription: updatedPrescription
  });
});

// @desc    Renouveler une prescription
// @route   POST /api/prescriptions/:id/renew
// @access  Private (Médecins seulement)
const renewPrescription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { reason, modifications } = req.body;
  
  validateObjectId(id, 'ID prescription');

  const prescription = await Prescription.findById(id);

  if (!prescription) {
    throw new AppError('Prescription introuvable', 404);
  }

  // Vérifier que la prescription peut être renouvelée
  if (prescription.status === 'cancelled') {
    throw new AppError('Impossible de renouveler une prescription annulée', 400);
  }

  await prescription.renew(req.user._id, reason, modifications);

  await prescription.populate('patient', 'name email phone');
  await prescription.populate('doctor', 'name specialization');

  res.json({
    success: true,
    message: 'Prescription renouvelée avec succès',
    prescription
  });
});

// @desc    Obtenir les prescriptions d'un patient
// @route   GET /api/prescriptions/patient/:patientId
// @access  Private
const getPatientPrescriptions = asyncHandler(async (req, res) => {
  const { patientId } = req.params;
  const { status, fromDate, toDate } = req.query;
  
  validateObjectId(patientId, 'ID patient');

  // Vérifier l'accès au patient
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && patientId !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  const options = {
    status,
    fromDate: fromDate ? new Date(fromDate) : undefined,
    toDate: toDate ? new Date(toDate) : undefined
  };

  const prescriptions = await Prescription.findByPatient(patientId, options);

  res.json({
    success: true,
    count: prescriptions.length,
    prescriptions
  });
});

// @desc    Obtenir les prescriptions d'un médecin
// @route   GET /api/prescriptions/doctor/:doctorId
// @access  Private (Médecin lui-même ou Admin)
const getDoctorPrescriptions = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { status, fromDate, toDate } = req.query;
  
  validateObjectId(doctorId, 'ID médecin');

  // Vérifier l'accès
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'doctor' && doctorId !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  if (!['doctor', 'admin'].includes(userRole)) {
    throw new AppError('Accès refusé', 403);
  }

  const filter = { doctor: doctorId };

  if (status) {
    filter.status = status;
  }

  if (fromDate || toDate) {
    filter.date = {};
    if (fromDate) filter.date.$gte = new Date(fromDate);
    if (toDate) filter.date.$lte = new Date(toDate);
  }

  const prescriptions = await Prescription.find(filter)
    .populate('patient', 'name email phone')
    .populate('consultation', 'date reason')
    .sort({ date: -1 });

  res.json({
    success: true,
    count: prescriptions.length,
    prescriptions
  });
});

// @desc    Supprimer une prescription
// @route   DELETE /api/prescriptions/:id
// @access  Private (Médecin créateur ou Admin)
const deletePrescription = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID prescription');

  const prescription = await Prescription.findById(id);

  if (!prescription) {
    throw new AppError('Prescription introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole !== 'admin' && prescription.doctor.toString() !== userId) {
    throw new AppError('Seul le médecin créateur ou un admin peut supprimer cette prescription', 403);
  }

  await Prescription.findByIdAndDelete(id);

  res.json({
    success: true,
    message: 'Prescription supprimée avec succès'
  });
});

// @desc    Obtenir les statistiques des prescriptions
// @route   GET /api/prescriptions/stats
// @access  Private (Admin/Médecins)
const getPrescriptionStats = asyncHandler(async (req, res) => {
  const userRole = req.user.role;
  
  if (!['admin', 'doctor'].includes(userRole)) {
    throw new AppError('Accès refusé', 403);
  }

  const matchFilter = {};
  
  // Si c'est un médecin, filtrer par ses prescriptions
  if (userRole === 'doctor') {
    matchFilter.doctor = req.user._id;
  }

  const stats = await Prescription.aggregate([
    { $match: matchFilter },
    {
      $group: {
        _id: '$status',
        count: { $sum: 1 }
      }
    }
  ]);

  const total = await Prescription.countDocuments(matchFilter);
  
  const recentPrescriptions = await Prescription.countDocuments({
    ...matchFilter,
    date: { $gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) }
  });

  res.json({
    success: true,
    stats: {
      total,
      recent: recentPrescriptions,
      byStatus: stats
    }
  });
});

// Routes
router.get('/', getPrescriptions);
router.get('/stats', authorize('admin', 'doctor'), getPrescriptionStats);
router.get('/patient/:patientId', getPatientPrescriptions);
router.get('/doctor/:doctorId', getDoctorPrescriptions);
router.get('/:id', getPrescriptionById);
router.post('/', doctorOnly, createPrescription);
router.put('/:id', doctorOnly, updatePrescription);
router.post('/:id/renew', doctorOnly, renewPrescription);
router.delete('/:id', deletePrescription);

module.exports = router;