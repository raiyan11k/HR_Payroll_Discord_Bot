/**
 * Base Service Class
 * Provides common functionality for all services
 */

const logger = require('../utils/logger');
const { AuditLog } = require('../models');

class BaseService {
  constructor(model, modelName) {
    this.model = model;
    this.modelName = modelName;
  }

  /**
   * Find by ID
   * @param {string} id 
   * @param {object} populateOptions 
   * @returns {Promise<Document>}
   */
  async findById(id, populateOptions = null) {
    try {
      let query = this.model.findById(id);
      if (populateOptions) {
        query = query.populate(populateOptions);
      }
      return await query;
    } catch (error) {
      logger.error(`${this.modelName} findById error:`, error);
      throw error;
    }
  }

  /**
   * Find one document
   * @param {object} filter 
   * @param {object} populateOptions 
   * @returns {Promise<Document>}
   */
  async findOne(filter, populateOptions = null) {
    try {
      let query = this.model.findOne(filter);
      if (populateOptions) {
        query = query.populate(populateOptions);
      }
      return await query;
    } catch (error) {
      logger.error(`${this.modelName} findOne error:`, error);
      throw error;
    }
  }

  /**
   * Find multiple documents
   * @param {object} filter 
   * @param {object} options - { sort, limit, skip, populate }
   * @returns {Promise<Document[]>}
   */
  async find(filter = {}, options = {}) {
    try {
      let query = this.model.find(filter);
      
      if (options.sort) query = query.sort(options.sort);
      if (options.skip) query = query.skip(options.skip);
      if (options.limit) query = query.limit(options.limit);
      if (options.populate) query = query.populate(options.populate);
      if (options.select) query = query.select(options.select);
      
      return await query;
    } catch (error) {
      logger.error(`${this.modelName} find error:`, error);
      throw error;
    }
  }

  /**
   * Create a new document
   * @param {object} data 
   * @param {object} auditInfo - { performedBy, source }
   * @returns {Promise<Document>}
   */
  async create(data, auditInfo = null) {
    try {
      const document = await this.model.create(data);
      
      if (auditInfo) {
        await this.logAudit('create', document._id, auditInfo, null, data);
      }
      
      return document;
    } catch (error) {
      logger.error(`${this.modelName} create error:`, error);
      throw error;
    }
  }

  /**
   * Update a document
   * @param {string} id 
   * @param {object} data 
   * @param {object} auditInfo 
   * @returns {Promise<Document>}
   */
  async update(id, data, auditInfo = null) {
    try {
      const previous = await this.model.findById(id).lean();
      const document = await this.model.findByIdAndUpdate(id, data, { new: true });
      
      if (auditInfo && document) {
        await this.logAudit('update', id, auditInfo, previous, data);
      }
      
      return document;
    } catch (error) {
      logger.error(`${this.modelName} update error:`, error);
      throw error;
    }
  }

  /**
   * Delete a document
   * @param {string} id 
   * @param {object} auditInfo 
   * @returns {Promise<Document>}
   */
  async delete(id, auditInfo = null) {
    try {
      const document = await this.model.findByIdAndDelete(id);
      
      if (auditInfo && document) {
        await this.logAudit('delete', id, auditInfo, document.toObject(), null);
      }
      
      return document;
    } catch (error) {
      logger.error(`${this.modelName} delete error:`, error);
      throw error;
    }
  }

  /**
   * Count documents
   * @param {object} filter 
   * @returns {Promise<number>}
   */
  async count(filter = {}) {
    try {
      return await this.model.countDocuments(filter);
    } catch (error) {
      logger.error(`${this.modelName} count error:`, error);
      throw error;
    }
  }

  /**
   * Paginate results
   * @param {object} filter 
   * @param {number} page 
   * @param {number} limit 
   * @param {object} options 
   * @returns {Promise<{ data, pagination }>}
   */
  async paginate(filter = {}, page = 1, limit = 10, options = {}) {
    try {
      const skip = (page - 1) * limit;
      const total = await this.count(filter);
      const totalPages = Math.ceil(total / limit);
      
      const data = await this.find(filter, {
        ...options,
        skip,
        limit,
      });

      return {
        data,
        pagination: {
          page,
          limit,
          total,
          totalPages,
          hasNext: page < totalPages,
          hasPrev: page > 1,
        },
      };
    } catch (error) {
      logger.error(`${this.modelName} paginate error:`, error);
      throw error;
    }
  }

  /**
   * Log audit trail
   * @private
   */
  async logAudit(action, resourceId, auditInfo, previousValue, newValue) {
    try {
      await AuditLog.log({
        action,
        resourceType: this.modelName.toLowerCase(),
        resourceId,
        performedBy: auditInfo.performedBy,
        performedByName: auditInfo.performedByName,
        performedByRole: auditInfo.performedByRole,
        source: auditInfo.source || 'api',
        previousValue,
        newValue,
        ipAddress: auditInfo.ipAddress,
        userAgent: auditInfo.userAgent,
        discordContext: auditInfo.discordContext,
      });
    } catch (error) {
      logger.error('Audit log error:', error);
    }
  }
}

module.exports = BaseService;
