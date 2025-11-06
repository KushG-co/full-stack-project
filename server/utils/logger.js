// server/utils/logger.js
const { v4: uuidv4 } = require('uuid');

/**
 * Structured logging utility with correlation IDs
 */
class Logger {
  constructor() {
    this.logs = [];
  }

  /**
   * Generate correlation ID for request
   */
  generateCorrelationId() {
    return uuidv4();
  }

  /**
   * Log authentication event
   */
  logAuthEvent(event, data = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      event,
      correlationId: data.correlationId || this.generateCorrelationId(),
      userId: data.userId || null,
      provider: data.provider || null,
      ip: data.ip || null,
      userAgent: data.userAgent || null,
      success: data.success !== undefined ? data.success : true,
      error: data.error || null,
      metadata: data.metadata || {}
    };

    console.log(JSON.stringify(logEntry));
    this.logs.push(logEntry);

    // Keep only last 1000 logs in memory
    if (this.logs.length > 1000) {
      this.logs.shift();
    }

    return logEntry.correlationId;
  }

  /**
   * Log security event
   */
  logSecurityEvent(event, data = {}) {
    const logEntry = {
      timestamp: new Date().toISOString(),
      type: 'security',
      event,
      correlationId: data.correlationId || this.generateCorrelationId(),
      ip: data.ip || null,
      userAgent: data.userAgent || null,
      severity: data.severity || 'medium',
      details: data.details || {}
    };

    console.warn(JSON.stringify(logEntry));
    return logEntry.correlationId;
  }

  /**
   * Get logs for a correlation ID
   */
  getLogsByCorrelationId(correlationId) {
    return this.logs.filter(log => log.correlationId === correlationId);
  }

  /**
   * Get authentication metrics
   */
  getMetrics() {
    const now = Date.now();
    const last24h = this.logs.filter(
      log => new Date(log.timestamp).getTime() > now - 24 * 60 * 60 * 1000
    );

    const successCount = last24h.filter(log => log.success).length;
    const failureCount = last24h.filter(log => !log.success).length;
    const providerCounts = {};

    last24h.forEach(log => {
      if (log.provider) {
        providerCounts[log.provider] = (providerCounts[log.provider] || 0) + 1;
      }
    });

    return {
      last24h: {
        total: last24h.length,
        success: successCount,
        failure: failureCount,
        successRate: last24h.length > 0 ? (successCount / last24h.length * 100).toFixed(2) : 0,
        byProvider: providerCounts
      }
    };
  }
}

module.exports = new Logger();

