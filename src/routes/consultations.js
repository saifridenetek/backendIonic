const express = require('express');
const Consultation = require('../models/Consultation');
const User = require('../models/User');
const Prescription = require('../models/Prescription');
const { doctorOnly, authorize } = require('../middleware/auth');
const { asyncHandler, AppError, validateObjectId } = require('../middleware/errorHandler');

const router = express.Router();

// @desc    Obtenir toutes les consultations
// @route   GET /api/consultations
// @access  Private
const getConsultations = asyncHandler(async (req, res) => {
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
    if (fromDate) filter.date.$gte = new Date(fromDate);
    if (toDate) filter.date.$lte = new Date(toDate);
  }

  // Pagination
  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { date: -1 }
  };

  const consultations = await Consultation.find(filter)
    .populate('patient', 'name email phone dateOfBirth')
    .populate('doctor', 'name specialization')
    .populate('appointment', 'date time')
    .populate('prescriptions')
    .sort(options.sort)
    .limit(options.limit * 1)
    .skip((options.page - 1) * options.limit);

  const total = await Consultation.countDocuments(filter);

  res.json({
    success: true,
    count: consultations.length,
    total,
    currentPage: options.page,
    totalPages: Math.ceil(total / options.limit),
    consultations
  });
});

// @desc    Obtenir une consultation par ID
// @route   GET /api/consultations/:id
// @access  Private
const getConsultationById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID consultation');

  const consultation = await Consultation.findById(id)
    .populate('patient', 'name email phone dateOfBirth address emergencyContact')
    .populate('doctor', 'name specialization licenseNumber')
    .populate('appointment', 'date time duration type')
    .populate('prescriptions');

  if (!consultation) {
    throw new AppError('Consultation introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && consultation.patient._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  if (userRole === 'doctor' && consultation.doctor._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  res.json({
    success: true,
    consultation
  });
});

// @desc    Créer une nouvelle consultation
// @route   POST /api/consultations
// @access  Private (Médecins seulement)
const createConsultation = asyncHandler(async (req, res) => {
  const {
    patient,
    appointment,
    reason,
    symptoms,
    physicalExamination,
    primaryDiagnosis,
    secondaryDiagnoses,
    treatmentPlan,
    vitals,
    orderedTests,
    followUp,
    privateNotes
  } = req.body;

  // Validation des champs requis
  if (!patient || !reason || !symptoms || !primaryDiagnosis || !treatmentPlan) {
    throw new AppError('Patient, motif, symptômes, diagnostic principal et plan de traitement sont requis', 400);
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

  // Vérifier le rendez-vous si fourni
  if (appointment) {
    validateObjectId(appointment, 'ID rendez-vous');
    
    const Appointment = require('../models/Appointment');
    const appointmentExists = await Appointment.findOne({
      _id: appointment,
      patient,
      doctor: req.user._id
    });

    if (!appointmentExists) {
      throw new AppError('Rendez-vous introuvable ou non autorisé', 404);
    }
  }

  const consultationData = {
    patient,
    doctor: req.user._id,
    appointment,
    reason,
    symptoms,
    physicalExamination,
    primaryDiagnosis,
    secondaryDiagnoses,
    treatmentPlan,
    vitals,
    orderedTests,
    followUp,
    privateNotes,
    status: 'in_progress'
  };

  const consultation = await Consultation.create(consultationData);

  // Populate pour la réponse
  await consultation.populate('patient', 'name email phone');
  await consultation.populate('doctor', 'name specialization');

  res.status(201).json({
    success: true,
    message: 'Consultation créée avec succès',
    consultation
  });
});

// @desc    Mettre à jour une consultation
// @route   PUT /api/consultations/:id
// @access  Private (Médecin créateur seulement)
const updateConsultation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID consultation');

  const consultation = await Consultation.findById(id);

  if (!consultation) {
    throw new AppError('Consultation introuvable', 404);
  }

  // Seul le médecin qui a créé la consultation peut la modifier
  if (consultation.doctor.toString() !== req.user._id.toString()) {
    throw new AppError('Seul le médecin créateur peut modifier cette consultation', 403);
  }

  // Champs autorisés à la modification
  const allowedFields = [
    'reason', 'symptoms', 'physicalExamination', 'primaryDiagnosis',
    'secondaryDiagnoses', 'treatmentPlan', 'vitals', 'orderedTests',
    'followUp', 'privateNotes', 'status'
  ];

  const fieldsToUpdate = {};
  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      fieldsToUpdate[field] = req.body[field];
    }
  });

  const updatedConsultation = await Consultation.findByIdAndUpdate(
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
    message: 'Consultation mise à jour avec succès',
    consultation: updatedConsultation
  });
});

// @desc    Terminer une consultation
// @route   PUT /api/consultations/:id/complete
// @access  Private (Médecin créateur seulement)
const completeConsultation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { duration } = req.body;
  
  validateObjectId(id, 'ID consultation');

  const consultation = await Consultation.findById(id);

  if (!consultation) {
    throw new AppError('Consultation introuvable', 404);
  }

  // Seul le médecin qui a créé la consultation peut la terminer
  if (consultation.doctor.toString() !== req.user._id.toString()) {
    throw new AppError('Seul le médecin créateur peut terminer cette consultation', 403);
  }

  if (consultation.status === 'completed') {
    throw new AppError('Consultation déjà terminée', 400);
  }

  // Définir la durée si fournie
  if (duration) {
    consultation.duration = duration;
  }

  await consultation.complete();

  // Mettre à jour le rendez-vous associé si existe
  if (consultation.appointment) {
    const Appointment = require('../models/Appointment');
    await Appointment.findByIdAndUpdate(consultation.appointment, {
      status: 'completed'
    });
  }

  await consultation.populate('patient', 'name email phone');
  await consultation.populate('doctor', 'name specialization');

  res.json({
    success: true,
    message: 'Consultation terminée avec succès',
    consultation
  });
});

// @desc    Ajouter une prescription à une consultation
// @route   POST /api/consultations/:id/prescriptions
// @access  Private (Médecin créateur seulement)
const addPrescriptionToConsultation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const prescriptionData = req.body;
  
  validateObjectId(id, 'ID consultation');

  const consultation = await Consultation.findById(id);

  if (!consultation) {
    throw new AppError('Consultation introuvable', 404);
  }

  // Seul le médecin qui a créé la consultation peut ajouter une prescription
  if (consultation.doctor.toString() !== req.user._id.toString()) {
    throw new AppError('Seul le médecin créateur peut ajouter une prescription', 403);
  }

  // Créer la prescription
  const prescription = await Prescription.create({
    ...prescriptionData,
    patient: consultation.patient,
    doctor: consultation.doctor,
    consultation: consultation._id
  });

  // Ajouter la prescription à la consultation
  consultation.prescriptions.push(prescription._id);
  await consultation.save();

  await prescription.populate('patient', 'name email');
  await prescription.populate('doctor', 'name specialization');

  res.status(201).json({
    success: true,
    message: 'Prescription ajoutée à la consultation',
    prescription
  });
});

// @desc    Obtenir les consultations d'un patient
// @route   GET /api/consultations/patient/:patientId
// @access  Private
const getPatientConsultations = asyncHandler(async (req, res) => {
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

  const consultations = await Consultation.findByPatient(patientId, options);

  res.json({
    success: true,
    count: consultations.length,
    consultations
  });
});

// @desc    Obtenir les consultations d'un médecin
// @route   GET /api/consultations/doctor/:doctorId
// @access  Private (Médecin lui-même ou Admin)
const getDoctorConsultations = asyncHandler(async (req, res) => {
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

  const options = {
    status,
    fromDate: fromDate ? new Date(fromDate) : undefined,
    toDate: toDate ? new Date(toDate) : undefined
  };

  const consultations = await Consultation.findByDoctor(doctorId, options);

  res.json({
    success: true,
    count: consultations.length,
    consultations
  });
});

// @desc    Supprimer une consultation
// @route   DELETE /api/consultations/:id
// @access  Private (Admin seulement)
const deleteConsultation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID consultation');

  const consultation = await Consultation.findById(id);

  if (!consultation) {
    throw new AppError('Consultation introuvable', 404);
  }

  await Consultation.findByIdAndDelete(id);

  res.json({
    success: true,
    message: 'Consultation supprimée avec succès'
  });
});

// Routes
router.get('/', getConsultations);
router.get('/patient/:patientId', getPatientConsultations);
router.get('/doctor/:doctorId', getDoctorConsultations);
router.get('/:id', getConsultationById);
router.post('/', doctorOnly, createConsultation);
router.put('/:id', doctorOnly, updateConsultation);
router.put('/:id/complete', doctorOnly, completeConsultation);
router.post('/:id/prescriptions', doctorOnly, addPrescriptionToConsultation);
router.delete('/:id', authorize('admin'), deleteConsultation);

module.exports = router;