const express = require('express');
const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { authorize, doctorOnly, staffOnly, checkPatientAccess } = require('../middleware/auth');
const { asyncHandler, AppError, validateObjectId, validateDate, AppointmentConflictError } = require('../middleware/errorHandler');

const router = express.Router();

// @desc    Obtenir tous les rendez-vous
// @route   GET /api/appointments
// @access  Private
const getAppointments = asyncHandler(async (req, res) => {
  const { 
    patient, 
    doctor, 
    status, 
    date, 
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
  // Admin et réceptionniste voient tous les RDV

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

  if (date) {
    const targetDate = validateDate(date);
    const startOfDay = new Date(targetDate);
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date(targetDate);
    endOfDay.setHours(23, 59, 59, 999);
    
    filter.date = {
      $gte: startOfDay,
      $lte: endOfDay
    };
  } else if (fromDate || toDate) {
    filter.date = {};
    if (fromDate) {
      filter.date.$gte = validateDate(fromDate);
    }
    if (toDate) {
      filter.date.$lte = validateDate(toDate);
    }
  }

  // Pagination
  const options = {
    page: parseInt(page),
    limit: parseInt(limit),
    sort: { date: 1, time: 1 }
  };

  const appointments = await Appointment.find(filter)
    .populate('patient', 'name email phone dateOfBirth')
    .populate('doctor', 'name specialization')
    .populate('receptionist', 'name')
    .sort(options.sort)
    .limit(options.limit * 1)
    .skip((options.page - 1) * options.limit);

  const total = await Appointment.countDocuments(filter);

  res.json({
    success: true,
    count: appointments.length,
    total,
    currentPage: options.page,
    totalPages: Math.ceil(total / options.limit),
    appointments
  });
});

// @desc    Obtenir un rendez-vous par ID
// @route   GET /api/appointments/:id
// @access  Private
const getAppointmentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID rendez-vous');

  const appointment = await Appointment.findById(id)
    .populate('patient', 'name email phone dateOfBirth address emergencyContact')
    .populate('doctor', 'name specialization phone')
    .populate('receptionist', 'name');

  if (!appointment) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && appointment.patient._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  if (userRole === 'doctor' && appointment.doctor._id.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  res.json({
    success: true,
    appointment
  });
});

// @desc    Créer un nouveau rendez-vous
// @route   POST /api/appointments
// @access  Private
const createAppointment = asyncHandler(async (req, res) => {
  const {
    patient,
    doctor,
    date,
    time,
    duration = 30,
    type = 'consultation',
    reason,
    notes,
    isFirstVisit = false,
    isUrgent = false
  } = req.body;

  // Validation des champs requis
  if (!patient || !doctor || !date || !time || !reason) {
    throw new AppError('Patient, médecin, date, heure et motif sont requis', 400);
  }

  validateObjectId(patient, 'ID patient');
  validateObjectId(doctor, 'ID médecin');
  
  const appointmentDate = validateDate(date);

  // Vérifier que la date n'est pas dans le passé
  const now = new Date();
  if (appointmentDate < now.setHours(0, 0, 0, 0)) {
    throw new AppError('Impossible de créer un rendez-vous dans le passé', 400);
  }

  // Vérifier que le patient et le médecin existent
  const patientExists = await User.findOne({ _id: patient, role: 'patient', isActive: true });
  if (!patientExists) {
    throw new AppError('Patient introuvable ou inactif', 404);
  }

  const doctorExists = await User.findOne({ _id: doctor, role: 'doctor', isActive: true });
  if (!doctorExists) {
    throw new AppError('Médecin introuvable ou inactif', 404);
  }

  // Vérifier la disponibilité du médecin
  const isAvailable = await Appointment.checkDoctorAvailability(doctor, appointmentDate, time, duration);
  if (!isAvailable) {
    throw new AppointmentConflictError('Le médecin n\'est pas disponible à cette heure');
  }

  // Déterminer qui crée le RDV
  const userRole = req.user.role;
  let createdBy = userRole;
  const appointmentData = {
    patient,
    doctor,
    date: appointmentDate,
    time,
    duration,
    type,
    reason,
    notes,
    isFirstVisit,
    isUrgent,
    createdBy
  };

  // Ajouter le réceptionniste si c'est lui qui crée
  if (userRole === 'receptionist') {
    appointmentData.receptionist = req.user._id;
  }

  const appointment = await Appointment.create(appointmentData);

  // Populate pour la réponse
  await appointment.populate('patient', 'name email phone');
  await appointment.populate('doctor', 'name specialization');
  if (appointment.receptionist) {
    await appointment.populate('receptionist', 'name');
  }

  res.status(201).json({
    success: true,
    message: 'Rendez-vous créé avec succès',
    appointment
  });
});

// @desc    Mettre à jour un rendez-vous
// @route   PUT /api/appointments/:id
// @access  Private
const updateAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID rendez-vous');

  const appointment = await Appointment.findById(id);

  if (!appointment) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  // Vérifier les permissions
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  if (userRole === 'patient' && appointment.patient.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  if (userRole === 'doctor' && appointment.doctor.toString() !== userId) {
    throw new AppError('Accès refusé', 403);
  }

  // Champs autorisés à la modification
  const allowedFields = ['date', 'time', 'duration', 'type', 'reason', 'notes', 'isUrgent'];
  const fieldsToUpdate = {};

  allowedFields.forEach(field => {
    if (req.body[field] !== undefined) {
      if (field === 'date') {
        fieldsToUpdate[field] = validateDate(req.body[field]);
      } else {
        fieldsToUpdate[field] = req.body[field];
      }
    }
  });

  // Si la date ou l'heure change, vérifier la disponibilité
  if (fieldsToUpdate.date || fieldsToUpdate.time) {
    const newDate = fieldsToUpdate.date || appointment.date;
    const newTime = fieldsToUpdate.time || appointment.time;
    const newDuration = fieldsToUpdate.duration || appointment.duration;

    const isAvailable = await Appointment.checkDoctorAvailability(
      appointment.doctor,
      newDate,
      newTime,
      newDuration,
      id
    );

    if (!isAvailable) {
      throw new AppointmentConflictError('Le médecin n\'est pas disponible à cette nouvelle heure');
    }
  }

  const updatedAppointment = await Appointment.findByIdAndUpdate(
    id,
    fieldsToUpdate,
    {
      new: true,
      runValidators: true
    }
  ).populate('patient', 'name email phone')
   .populate('doctor', 'name specialization')
   .populate('receptionist', 'name');

  res.json({
    success: true,
    message: 'Rendez-vous mis à jour avec succès',
    appointment: updatedAppointment
  });
});

// @desc    Changer le statut d'un rendez-vous
// @route   PUT /api/appointments/:id/status
// @access  Private
const updateAppointmentStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, reason } = req.body;
  
  validateObjectId(id, 'ID rendez-vous');

  if (!status) {
    throw new AppError('Statut requis', 400);
  }

  const validStatuses = ['scheduled', 'confirmed', 'completed', 'cancelled', 'no-show'];
  if (!validStatuses.includes(status)) {
    throw new AppError('Statut invalide', 400);
  }

  const appointment = await Appointment.findById(id);

  if (!appointment) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  // Vérifier les permissions pour changer le statut
  const userRole = req.user.role;
  const userId = req.user._id.toString();

  // Seuls les médecins, réceptionnistes et admins peuvent changer le statut
  if (userRole === 'patient') {
    // Les patients peuvent seulement annuler leurs propres RDV
    if (status !== 'cancelled' || appointment.patient.toString() !== userId) {
      throw new AppError('Accès refusé', 403);
    }
  }

  // Ajouter à l'historique des statuts
  appointment.statusHistory.push({
    status: appointment.status,
    changedBy: req.user._id,
    changedAt: new Date(),
    reason
  });

  appointment.status = status;

  const updatedAppointment = await appointment.save();

  await updatedAppointment.populate('patient', 'name email phone');
  await updatedAppointment.populate('doctor', 'name specialization');

  res.json({
    success: true,
    message: `Statut du rendez-vous changé en ${status}`,
    appointment: updatedAppointment
  });
});

// @desc    Supprimer un rendez-vous
// @route   DELETE /api/appointments/:id
// @access  Private (Admin/Staff seulement)
const deleteAppointment = asyncHandler(async (req, res) => {
  const { id } = req.params;
  
  validateObjectId(id, 'ID rendez-vous');

  const appointment = await Appointment.findById(id);

  if (!appointment) {
    throw new AppError('Rendez-vous introuvable', 404);
  }

  // Seuls les admins et réceptionnistes peuvent supprimer
  const userRole = req.user.role;
  if (!['admin', 'receptionist'].includes(userRole)) {
    throw new AppError('Accès refusé', 403);
  }

  await Appointment.findByIdAndDelete(id);

  res.json({
    success: true,
    message: 'Rendez-vous supprimé avec succès'
  });
});

// @desc    Obtenir les créneaux disponibles d'un médecin
// @route   GET /api/appointments/availability/:doctorId
// @access  Private
const getDoctorAvailability = asyncHandler(async (req, res) => {
  const { doctorId } = req.params;
  const { date } = req.query;
  
  validateObjectId(doctorId, 'ID médecin');

  if (!date) {
    throw new AppError('Date requise', 400);
  }

  const targetDate = validateDate(date);

  // Vérifier que le médecin existe
  const doctor = await User.findOne({ _id: doctorId, role: 'doctor', isActive: true });
  if (!doctor) {
    throw new AppError('Médecin introuvable', 404);
  }

  // Obtenir les RDV existants pour cette date
  const startOfDay = new Date(targetDate);
  startOfDay.setHours(0, 0, 0, 0);
  const endOfDay = new Date(targetDate);
  endOfDay.setHours(23, 59, 59, 999);

  const existingAppointments = await Appointment.find({
    doctor: doctorId,
    date: {
      $gte: startOfDay,
      $lte: endOfDay
    },
    status: { $in: ['scheduled', 'confirmed'] }
  }).select('time duration');

  // Générer les créneaux disponibles (8h-18h par défaut)
  const workingHours = {
    start: '08:00',
    end: '18:00'
  };

  const availableSlots = [];
  const slotDuration = 30; // minutes

  for (let hour = 8; hour < 18; hour++) {
    for (let minute = 0; minute < 60; minute += slotDuration) {
      const timeSlot = `${hour.toString().padStart(2, '0')}:${minute.toString().padStart(2, '0')}`;
      
      // Vérifier si ce créneau est libre
      const isConflict = existingAppointments.some(apt => {
        const aptStart = apt.time;
        const [aptHour, aptMinute] = aptStart.split(':').map(Number);
        const aptStartMinutes = aptHour * 60 + aptMinute;
        const aptEndMinutes = aptStartMinutes + apt.duration;
        
        const [slotHour, slotMinute] = timeSlot.split(':').map(Number);
        const slotStartMinutes = slotHour * 60 + slotMinute;
        const slotEndMinutes = slotStartMinutes + slotDuration;
        
        return (slotStartMinutes < aptEndMinutes && slotEndMinutes > aptStartMinutes);
      });

      if (!isConflict) {
        availableSlots.push({
          time: timeSlot,
          duration: slotDuration,
          available: true
        });
      }
    }
  }

  res.json({
    success: true,
    date: targetDate.toISOString().split('T')[0],
    doctor: {
      id: doctor._id,
      name: doctor.name,
      specialization: doctor.specialization
    },
    workingHours,
    availableSlots,
    totalSlots: availableSlots.length
  });
});

// Routes
router.get('/', getAppointments);
router.get('/availability/:doctorId', getDoctorAvailability);
router.get('/:id', getAppointmentById);
router.post('/', createAppointment);
router.put('/:id', updateAppointment);
router.put('/:id/status', updateAppointmentStatus);
router.delete('/:id', staffOnly, deleteAppointment);

module.exports = router;