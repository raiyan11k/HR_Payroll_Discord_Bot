/**
 * Holiday Routes
 * Holiday management endpoints
 */

const express = require('express');
const router = express.Router();
const { HolidayService } = require('../../shared/services');
const { authenticate, authorize } = require('../middleware/auth');
const { validate, schemas } = require('../middleware/validate');
const { asyncHandler, errors } = require('../middleware/errorHandler');
const { PERMISSIONS } = require('../../shared/constants/roles');

/**
 * @route GET /api/holidays
 * @desc Get holidays for a year
 * @access Private
 */
router.get('/',
  authenticate,
  asyncHandler(async (req, res) => {
    const { year, month } = req.query;
    const targetYear = parseInt(year) || new Date().getFullYear();

    let holidays;
    if (month) {
      holidays = await HolidayService.getForMonth(parseInt(month), targetYear);
    } else {
      holidays = await HolidayService.getForYear(targetYear);
    }

    res.json({
      success: true,
      data: { holidays },
    });
  })
);

/**
 * @route GET /api/holidays/upcoming
 * @desc Get upcoming holidays
 * @access Private
 */
router.get('/upcoming',
  authenticate,
  asyncHandler(async (req, res) => {
    const { limit } = req.query;

    const holidays = await HolidayService.getUpcoming(parseInt(limit) || 5);

    res.json({
      success: true,
      data: { holidays },
    });
  })
);

/**
 * @route GET /api/holidays/:id
 * @desc Get holiday by ID
 * @access Private
 */
router.get('/:id',
  authenticate,
  asyncHandler(async (req, res) => {
    const holiday = await HolidayService.findById(req.params.id);

    if (!holiday) {
      throw errors.NotFound('Holiday not found');
    }

    res.json({
      success: true,
      data: { holiday },
    });
  })
);

/**
 * @route POST /api/holidays
 * @desc Create new holiday
 * @access Private - HR Admin, Super Admin
 */
router.post('/',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HOLIDAYS),
  validate(schemas.holiday),
  asyncHandler(async (req, res) => {
    const holiday = await HolidayService.createHoliday(
      req.body,
      req.auditInfo
    );

    res.status(201).json({
      success: true,
      data: { holiday },
      message: 'Holiday created successfully',
    });
  })
);

/**
 * @route PUT /api/holidays/:id
 * @desc Update holiday
 * @access Private - HR Admin, Super Admin
 */
router.put('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HOLIDAYS),
  validate(schemas.holiday),
  asyncHandler(async (req, res) => {
    const holiday = await HolidayService.update(
      req.params.id,
      req.body,
      req.auditInfo
    );

    if (!holiday) {
      throw errors.NotFound('Holiday not found');
    }

    res.json({
      success: true,
      data: { holiday },
      message: 'Holiday updated successfully',
    });
  })
);

/**
 * @route DELETE /api/holidays/:id
 * @desc Delete holiday
 * @access Private - HR Admin, Super Admin
 */
router.delete('/:id',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HOLIDAYS),
  asyncHandler(async (req, res) => {
    const holiday = await HolidayService.update(
      req.params.id,
      { isActive: false },
      req.auditInfo
    );

    if (!holiday) {
      throw errors.NotFound('Holiday not found');
    }

    res.json({
      success: true,
      message: 'Holiday deleted successfully',
    });
  })
);

/**
 * @route POST /api/holidays/bulk
 * @desc Bulk create holidays
 * @access Private - Super Admin
 */
router.post('/bulk',
  authenticate,
  authorize(PERMISSIONS.MANAGE_HOLIDAYS),
  asyncHandler(async (req, res) => {
    const { holidays } = req.body;

    if (!Array.isArray(holidays) || holidays.length === 0) {
      throw errors.BadRequest('Holidays array is required');
    }

    const result = await HolidayService.bulkCreate(holidays, req.auditInfo);

    res.status(201).json({
      success: true,
      data: result,
      message: `Created ${result.success} holidays, ${result.failed} failed`,
    });
  })
);

/**
 * @route GET /api/holidays/check/:date
 * @desc Check if a date is a holiday
 * @access Private
 */
router.get('/check/:date',
  authenticate,
  asyncHandler(async (req, res) => {
    const { departmentId } = req.query;
    const date = new Date(req.params.date);

    if (isNaN(date.getTime())) {
      throw errors.BadRequest('Invalid date format');
    }

    const holiday = await HolidayService.isHoliday(date, departmentId);

    res.json({
      success: true,
      data: {
        isHoliday: !!holiday,
        holiday: holiday || null,
      },
    });
  })
);

module.exports = router;
