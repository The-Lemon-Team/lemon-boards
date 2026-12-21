import * as zlib from 'zlib';
import type { NextFunction, Request, Response } from 'express';

const MIN_COMPRESS_BYTES = 1024;
const COMPRESSIBLE_CONTENT_TYPE = /^(application\/(json|javascript|xml)|text\/)/i;

/**
 * Lightweight zero-dependency gzip response middleware for JSON/text API responses.
 * Skips binary media endpoints and small payloads (< 1 KB) so Range/streaming stays untouched.
 */
export function httpCompressionMiddleware(req: Request, res: Response, next: NextFunction): void {
  const acceptEncoding = String(req.headers['accept-encoding'] || '');
  if (!/\bgzip\b/i.test(acceptEncoding)) {
    next();
    return;
  }
  const url = req.originalUrl || req.url || '';
  if (url.includes('/media/') && !url.includes('/media/library')) {
    next();
    return;
  }

  const origSend = res.send.bind(res);
  res.send = ((body?: unknown) => {
    if (res.headersSent || res.getHeader('content-encoding')) {
      return origSend(body);
    }
    const contentType = String(res.getHeader('content-type') || '');
    let buf: Buffer | null = null;
    if (Buffer.isBuffer(body)) {
      if (COMPRESSIBLE_CONTENT_TYPE.test(contentType)) buf = body;
    } else if (typeof body === 'string') {
      if (!contentType || COMPRESSIBLE_CONTENT_TYPE.test(contentType)) {
        buf = Buffer.from(body, 'utf8');
      }
    } else if (body !== null && body !== undefined && typeof body === 'object') {
      buf = Buffer.from(JSON.stringify(body), 'utf8');
      if (!contentType) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }

    if (!buf || buf.byteLength < MIN_COMPRESS_BYTES) {
      return origSend(body);
    }

    const existingVary = String(res.getHeader('vary') || '');
    if (!/\baccept-encoding\b/i.test(existingVary)) {
      res.setHeader('Vary', existingVary ? `${existingVary}, Accept-Encoding` : 'Accept-Encoding');
    }

    const compressed = zlib.gzipSync(buf, { level: zlib.constants.Z_BEST_SPEED });
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Content-Length', String(compressed.byteLength));
    return origSend(compressed);
  }) as Response['send'];

  next();
}
