import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { ActorsService } from './actors.service';

@ApiTags('actors')
@Controller('actors')
export class ActorsController {
  constructor(private readonly actors: ActorsService) {}

  @Get()
  @ApiOperation({ summary: 'Canonical Lemon Heroes characters (24) enriched with live Lemon Universe actors' })
  list() {
    return this.actors.listActors();
  }

  @Get('status')
  @ApiOperation({ summary: 'Actors bridge status (Lemon Universe /api/actors reachability)' })
  status() {
    return this.actors.getStatus();
  }
}
