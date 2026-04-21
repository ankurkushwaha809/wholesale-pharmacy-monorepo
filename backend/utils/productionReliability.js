/**
 * Circuit Breaker & Rate Limiter for Razorpay API
 * Enterprise-grade reliability pattern
 *
 * Circuit Breaker States:
 * - CLOSED: Normal operation, requests go through
 * - OPEN: Too many failures, reject requests immediately
 * - HALF_OPEN: Testing if service recovered, allow limited requests
 */

class CircuitBreaker {
  constructor(options = {}) {
    this.failureThreshold = options.failureThreshold || 5; // Failures to trigger OPEN
    this.successThreshold = options.successThreshold || 2; // Successes to move from HALF_OPEN → CLOSED
    this.timeout = options.timeout || 60000; // ms to wait before trying HALF_OPEN
    this.halfOpenTimeout = options.halfOpenTimeout || 30000; // ms for HALF_OPEN test requests

    this.state = "CLOSED";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    this.lastStateChangeTime = Date.now();
  }

  /**
   * Record a successful request
   */
  recordSuccess() {
    this.failureCount = 0;

    if (this.state === "HALF_OPEN") {
      this.successCount++;
      if (this.successCount >= this.successThreshold) {
        this.setState("CLOSED");
      }
    }
  }

  /**
   * Record a failed request
   */
  recordFailure(error) {
    this.lastFailureTime = Date.now();
    this.failureCount++;

    if (this.failureCount >= this.failureThreshold && this.state !== "OPEN") {
      this.setState("OPEN");
    }

    return error;
  }

  /**
   * Check if request is allowed
   */
  canExecute() {
    if (this.state === "CLOSED") {
      return true;
    }

    if (this.state === "OPEN") {
      const timeSinceLastFailure = Date.now() - this.lastFailureTime;
      if (timeSinceLastFailure >= this.timeout) {
        this.setState("HALF_OPEN");
        return true;
      }
      return false;
    }

    if (this.state === "HALF_OPEN") {
      return true; // Allow limited requests
    }

    return false;
  }

  /**
   * Execute function with circuit breaker protection
   */
  async execute(fn) {
    if (!this.canExecute()) {
      const error = new Error(
        `Circuit breaker is ${this.state}. Razorpay API temporarily unavailable.`
      );
      error.code = "CIRCUIT_BREAKER_OPEN";
      throw error;
    }

    try {
      const result = await fn();
      this.recordSuccess();
      return result;
    } catch (error) {
      this.recordFailure(error);
      throw error;
    }
  }

  /**
   * Change state with logging
   */
  setState(newState) {
    const oldState = this.state;
    this.state = newState;
    this.lastStateChangeTime = Date.now();
    this.successCount = 0;

    console.warn(
      `[CIRCUIT_BREAKER] Razorpay API: ${oldState} → ${newState} at ${new Date().toISOString()}`
    );
  }

  /**
   * Get current state
   */
  getState() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime,
      lastStateChangeTime: this.lastStateChangeTime,
    };
  }

  /**
   * Reset circuit breaker (admin only)
   */
  reset() {
    this.state = "CLOSED";
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    this.lastStateChangeTime = Date.now();
    console.log("[CIRCUIT_BREAKER] Reset by admin");
  }
}

/**
 * Token Bucket Rate Limiter
 * Controls request rate to Razorpay API
 */
class RateLimiter {
  constructor(options = {}) {
    this.requestsPerSecond = options.requestsPerSecond || 10; // Razorpay limit: ~100 req/s, we use 10 for safety margin
    this.burstCapacity = options.burstCapacity || 20; // Allow temporary bursts
    this.tokens = this.burstCapacity;
    this.lastRefillTime = Date.now();
  }

  /**
   * Consume token; returns wait time if rate limited
   */
  async acquire() {
    this._refillTokens();

    if (this.tokens >= 1) {
      this.tokens--;
      return 0; // No wait
    }

    // Calculate wait time for next token
    const tokensNeeded = 1;
    const tokensPerMs = this.requestsPerSecond / 1000;
    const waitMs = Math.ceil((tokensNeeded - this.tokens) / tokensPerMs);

    await new Promise((resolve) => setTimeout(resolve, waitMs));
    return waitMs;
  }

  /**
   * Refill tokens based on elapsed time
   */
  _refillTokens() {
    const now = Date.now();
    const elapsedMs = now - this.lastRefillTime;
    const tokensToAdd = (elapsedMs * this.requestsPerSecond) / 1000;

    this.tokens = Math.min(
      this.burstCapacity,
      this.tokens + tokensToAdd
    );
    this.lastRefillTime = now;
  }

  /**
   * Get rate limiter stats
   */
  getStats() {
    this._refillTokens();
    return {
      availableTokens: Math.floor(this.tokens),
      capacity: this.burstCapacity,
      requestsPerSecond: this.requestsPerSecond,
    };
  }
}

/**
 * Retry strategy with exponential backoff
 */
class RetryStrategy {
  constructor(options = {}) {
    this.maxRetries = options.maxRetries || 5;
    this.initialDelayMs = options.initialDelayMs || 1000; // 1 second
    this.maxDelayMs = options.maxDelayMs || 60000; // 60 seconds
    this.backoffMultiplier = options.backoffMultiplier || 2; // Exponential
    this.jitterFactor = options.jitterFactor || 0.1; // ±10% random jitter
  }

  /**
   * Get delay for retry attempt
   */
  getDelay(attemptNumber) {
    const exponentialDelay =
      this.initialDelayMs * Math.pow(this.backoffMultiplier, attemptNumber);
    const cappedDelay = Math.min(exponentialDelay, this.maxDelayMs);
    const jitter = cappedDelay * this.jitterFactor * (Math.random() - 0.5) * 2;

    return Math.max(0, Math.round(cappedDelay + jitter));
  }

  /**
   * Execute function with retry logic
   */
  async execute(fn, context = {}) {
    let lastError;

    for (let attempt = 0; attempt <= this.maxRetries; attempt++) {
      try {
        return await fn(attempt);
      } catch (error) {
        lastError = error;

        // Don't retry certain errors
        if (error.code === "INVALID_REFUND_INPUT") {
          throw error; // Validation errors shouldn't be retried
        }

        if (attempt < this.maxRetries) {
          const delayMs = this.getDelay(attempt);
          console.log(
            `[RETRY] Attempt ${attempt + 1}/${this.maxRetries} failed. Waiting ${delayMs}ms before retry.`,
            { orderId: context.orderId, error: error.message }
          );

          await new Promise((resolve) => setTimeout(resolve, delayMs));
        }
      }
    }

    throw lastError;
  }

  /**
   * Determine if error is retryable
   */
  isRetryable(error) {
    const retryableErrorCodes = [
      "ECONNRESET",
      "ECONNREFUSED",
      "ETIMEDOUT",
      "EHOSTUNREACH",
      "RAZORPAY_TIMEOUT",
      "RAZORPAY_SERVICE_UNAVAILABLE",
    ];

    return (
      retryableErrorCodes.includes(error.code) ||
      (error.statusCode >= 500 && error.statusCode < 600) // 5xx errors
    );
  }
}

export { CircuitBreaker, RateLimiter, RetryStrategy };
