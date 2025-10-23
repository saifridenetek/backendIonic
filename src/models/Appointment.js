const mongoose = require('mongoose');

const appointmentSchema = new mongoose.Schema({
  patient: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Le patient est requis']
  },
  doctor: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Le médecin est requis']
  },
  receptionist: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: function() {
      return this.createdBy === 'receptionist';
    }
  },
  date: {
    type: Date,
    required: [true, 'La date est requise']
  },
  time: {
    type: String,
    required: [true, 'L\'heure est requise'],
    match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Format d\'heure invalide (HH:MM)']
  },
  duration: {
    type: Number,
    default: 30,
    min: [15, 'La durée minimale est de 15 minutes'],
    max: [180, 'La durée maximale est de 3 heures']
  },
  type: {
    type: String,
    enum: ['consultation', 'controle', 'urgence', 'preventif'],
    default: 'consultation'
  },
  status: {
    type: String,
    enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no-show'],
    default: 'scheduled'
  },
  reason: {
    type: String,
    required: [true, 'Le motif de consultation est requis'],
    maxlength: [500, 'Le motif ne peut pas dépasser 500 caractères']
  },
  notes: {
    type: String,
    maxlength: [1000, 'Les notes ne peuvent pas dépasser 1000 caractères']
  },
  isFirstVisit: {
    type: Boolean,
    default: false
  },
  isUrgent: {
    type: Boolean,
    default: false
  },
  // Informations de création
  createdBy: {
    type: String,
    enum: ['patient', 'doctor', 'receptionist', 'admin'],
    required: true
  },
  // Historique des changements de statut
  statusHistory: [{
    status: {
      type: String,
      enum: ['scheduled', 'confirmed', 'completed', 'cancelled', 'no-show']
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    changedAt: {
      type: Date,
      default: Date.now
    },
    reason: String
  }],
  // Rappels
  reminders: [{
    type: {
      type: String,
      enum: ['email', 'sms', 'push']
    },
    sentAt: Date,
    status: {
      type: String,
      enum: ['pending', 'sent', 'failed'],
      default: 'pending'
    }
  }]
}, {
  timestamps: true,
  toJSON: { virtuals: true },
  toObject: { virtuals: true }
});

// Virtual pour la date et heure combinées
appointmentSchema.virtual('datetime').get(function() {
  if (this.date && this.time) {
    const [hours, minutes] = this.time.split(':');
    const datetime = new Date(this.date);
    datetime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
    return datetime;
  }
  return null;
});

// Virtual pour vérifier si le rendez-vous est dans le passé
appointmentSchema.virtual('isPast').get(function() {
  if (this.datetime) {
    return this.datetime < new Date();
  }
  return false;
});

// Index pour optimiser les recherches
appointmentSchema.index({ patient: 1, date: 1 });
appointmentSchema.index({ doctor: 1, date: 1 });
appointmentSchema.index({ date: 1, time: 1 });
appointmentSchema.index({ status: 1 });
appointmentSchema.index({ createdAt: -1 });

// Middleware pour ajouter au statusHistory lors des changements de statut
appointmentSchema.pre('save', function(next) {
  if (this.isModified('status') && !this.isNew) {
    this.statusHistory.push({
      status: this.status,
      changedAt: new Date()
    });
  }
  next();
});

// Méthode pour vérifier la disponibilité du médecin
appointmentSchema.statics.checkDoctorAvailability = async function(doctorId, date, time, duration = 30, excludeId = null) {
  const startTime = new Date(date);
  const [hours, minutes] = time.split(':');
  startTime.setHours(parseInt(hours), parseInt(minutes), 0, 0);
  
  const endTime = new Date(startTime.getTime() + duration * 60000);
  
  const query = {
    doctor: doctorId,
    status: { $in: ['scheduled', 'confirmed'] },
    $expr: {
      $and: [
        { $eq: [{ $dateToString: { format: '%Y-%m-%d', date: '$date' } }, date.toISOString().split('T')[0]] },
        {
          $or: [
            // Le nouveau RDV commence pendant un RDV existant
            {
              $and: [
                { $lte: [{ $dateFromString: { dateString: { $concat: [{ $dateToString: { format: '%Y-%m-%d', date: '$date' } }, 'T', '$time', ':00.000Z'] } } }, startTime] },
                { $gt: [{ $add: [{ $dateFromString: { dateString: { $concat: [{ $dateToString: { format: '%Y-%m-%d', date: '$date' } }, 'T', '$time', ':00.000Z'] } } }, { $multiply: ['$duration', 60000] }] }, startTime] }
              ]
            },
            // Le nouveau RDV se termine pendant un RDV existant
            {
              $and: [
                { $lt: [{ $dateFromString: { dateString: { $concat: [{ $dateToString: { format: '%Y-%m-%d', date: '$date' } }, 'T', '$time', ':00.000Z'] } } }, endTime] },
                { $gte: [{ $add: [{ $dateFromString: { dateString: { $concat: [{ $dateToString: { format: '%Y-%m-%d', date: '$date' } }, 'T', '$time', ':00.000Z'] } } }, { $multiply: ['$duration', 60000] }] }, endTime] }
              ]
            }
          ]
        }
      ]
    }
  };
  
  if (excludeId) {
    query._id = { $ne: excludeId };
  }
  
  const conflictingAppointments = await this.find(query);
  return conflictingAppointments.length === 0;
};

module.exports = mongoose.model('Appointment', appointmentSchema);