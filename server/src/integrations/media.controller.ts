import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import * as fs from 'fs';
import * as fsPromises from 'fs/promises';
import * as path from 'path';
import { Readable } from 'stream';
import { MediaIntegrationService, UploadedBinaryFile } from './media-integration.service';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.m4a': 'audio/mp4',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.zip': 'application/zip',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

@ApiTags('media')
@Controller('media')
export class MediaController {
  constructor(private readonly media: MediaIntegrationService) {}

  @Post('upload')
  @ApiOperation({ summary: 'Upload image/audio/video/doc via @lemon/media-hub-neurons (local fallback if offline)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        folderPath: { type: 'string' },
        caption: { type: 'string' },
        tags: { type: 'string' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 50 * 1024 * 1024 } }))
  uploadFile(
    @UploadedFile() file: UploadedBinaryFile | undefined,
    @Body() body: Record<string, string | undefined>,
  ) {
    if (!file || !file.buffer || file.buffer.byteLength === 0) {
      throw new BadRequestException('File is required');
    }
    const tags = body?.tags
      ? body.tags.split(',').map((tag) => tag.trim()).filter(Boolean)
      : undefined;
    return this.media.uploadAttachment(file, {
      folderPath: body?.folderPath,
      caption: body?.caption,
      tags,
    });
  }

  @Get('library')
  @ApiOperation({ summary: 'Browse board media assets from Lemon Media Hub' })
  listLibrary(@Query('folderPath') folderPath?: string) {
    return this.media.listLibraryAssets(folderPath);
  }

  @Get('local/:filename')
  @ApiOperation({ summary: 'Serve local/seed attachment from disk with HTTP Range support' })
  async serveLocal(
    @Param('filename') filename: string,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    const filePath = this.media.getLocalMediaPath(filename);
    try {
      const stat = await fsPromises.stat(filePath);
      if (!stat.isFile()) throw new NotFoundException('File not found');
      const ext = path.extname(filePath).toLowerCase();
      res.setHeader('Content-Type', MIME_BY_EXT[ext] || 'application/octet-stream');
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Accept-Ranges', 'bytes');

      if (range && stat.size > 0) {
        const match = /^bytes=(\d*)-(\d*)$/i.exec(range.trim());
        if (match) {
          const rawStart = match[1] ? Number(match[1]) : 0;
          const rawEnd = match[2] ? Number(match[2]) : stat.size - 1;
          const start = Math.max(0, rawStart);
          const end = Math.min(stat.size - 1, rawEnd);
          if (Number.isFinite(start) && Number.isFinite(end) && start <= end && start < stat.size) {
            res.status(206);
            res.setHeader('Content-Range', `bytes ${start}-${end}/${stat.size}`);
            res.setHeader('Content-Length', String(end - start + 1));
            this.pipeWithCleanup(fs.createReadStream(filePath, { start, end }), res);
            return;
          }
          res.status(416);
          res.setHeader('Content-Range', `bytes */${stat.size}`);
          res.end();
          return;
        }
      }

      res.setHeader('Content-Length', String(stat.size));
      this.pipeWithCleanup(fs.createReadStream(filePath), res);
    } catch {
      throw new NotFoundException(`Local file '${filename}' not found`);
    }
  }

  @Get(':id/file/:variant')
  @ApiOperation({ summary: 'Proxy asset binary stream variant from Lemon Media Hub' })
  async proxyFileVariant(
    @Param('id') id: string,
    @Param('variant') variant: string,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.streamProxyFile(id, variant, range, res);
  }

  @Get(':id/file')
  @ApiOperation({ summary: 'Proxy asset binary stream from Lemon Media Hub' })
  async proxyFile(
    @Param('id') id: string,
    @Query('variant') variant: string | undefined,
    @Headers('range') range: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    await this.streamProxyFile(id, variant, range, res);
  }

  private async streamProxyFile(
    id: string,
    variant: string | undefined,
    range: string | undefined,
    res: Response,
  ): Promise<void> {
    const result = await this.media.fetchProxyFile(id, { variant, range });
    if (!result || !result.upstream.body) {
      throw new NotFoundException(`Media asset '${id}' unavailable`);
    }
    const { upstream } = result;
    res.status(upstream.status);
    for (const header of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'etag']) {
      const value = upstream.headers.get(header);
      if (value) res.setHeader(header, value);
    }
    res.setHeader('Cache-Control', result.fellBack ? 'public, max-age=30' : 'public, max-age=86400');
    const stream = Readable.fromWeb(upstream.body as never);
    this.pipeWithCleanup(stream, res);
  }

  private pipeWithCleanup(stream: Readable, res: Response): void {
    const destroyStream = () => {
      if (!stream.destroyed) stream.destroy();
    };
    res.on('close', destroyStream);
    stream.on('error', () => {
      res.off('close', destroyStream);
      if (!res.headersSent) res.status(502);
      res.end();
    });
    stream.pipe(res);
  }
}
