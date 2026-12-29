import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { HeroStylePolarity } from '@lemon/boards-sdk';
import { resolveIdentity } from '../common/request-context';
import {
  ApplyArtifactTouchDto,
  CreateLivingArtifactDto,
  HarvestSubArtifactDto,
  SynthesizeMetaArtifactDto,
} from './artifacts.dto';
import { ArtifactsService } from './artifacts.service';

@ApiTags('artifacts')
@Controller()
export class ArtifactsController {
  constructor(private readonly artifacts: ArtifactsService) {}

  @Get('artifacts/styles')
  @ApiOperation({ summary: 'List canonical LIGHT / DARK hero visual style polarities and unisex wearables for Living Artifacts' })
  listHeroStyles() {
    return this.artifacts.listHeroStylePolarities();
  }

  @Get('artifacts/heroes-5d')
  @ApiOperation({ summary: 'List frozen T0 5D character & profession baseline profiles for all 37 canonical heroes' })
  listHero5D() {
    return this.artifacts.listHero5DBaselines();
  }

  @Get('artifacts/syzygy')
  @ApiOperation({ summary: 'Compose a Syzygy Cross-Prism (Hero A via LIGHT/DARK prism of Hero B + unisex wearable)' })
  @ApiQuery({ name: 'subject', required: true, example: 'actor-easy' })
  @ApiQuery({ name: 'prism', required: true, example: 'actor-arni' })
  @ApiQuery({ name: 'polarity', required: false, enum: ['LIGHT', 'DARK'] })
  composeSyzygy(
    @Query('subject') subject: string,
    @Query('prism') prism: string,
    @Query('polarity') polarity?: string,
  ) {
    const pol: HeroStylePolarity = polarity?.toUpperCase() === 'LIGHT' ? 'LIGHT' : 'DARK';
    return this.artifacts.composeSyzygy(subject || 'actor-easy', prism || 'actor-arni', pol);
  }

  @Get('artifacts/actors/:actorId/contour')
  @ApiOperation({ summary: 'Get a character pinned opinion/revisit contour across all Living Artifacts (for lemon-heroes vectors)' })
  getHeroContour(@Param('actorId') actorId: string, @Req() req: Request) {
    return this.artifacts.getHeroArtifactContour(actorId, resolveIdentity(req));
  }

  @Get('artifacts/actors/:actorId/resume')
  @ApiOperation({ summary: 'GEN-70 Step 1: Get unified Live Hero Resume (tasks + artifacts + economy + 12-feature training vector)' })
  getHeroLiveResume(@Param('actorId') actorId: string, @Req() req: Request) {
    return this.artifacts.getHeroLiveResume(actorId, resolveIdentity(req));
  }

  @Get('boards/:slug/artifacts')
  @ApiOperation({ summary: 'List Living Artifacts on a board with live entropy and paradox summaries' })
  @ApiQuery({ name: 'collectionId', required: false })
  @ApiQuery({ name: 'projectSlug', required: false })
  @ApiQuery({ name: 'state', required: false })
  listBoardArtifacts(
    @Param('slug') slug: string,
    @Query('collectionId') collectionId: string | undefined,
    @Query('projectSlug') projectSlug: string | undefined,
    @Query('state') state: string | undefined,
    @Req() req: Request,
  ) {
    return this.artifacts.listBoardArtifacts(slug, resolveIdentity(req), {
      collectionId,
      projectSlug,
      state,
    });
  }

  @Post('boards/:slug/artifacts')
  @ApiOperation({ summary: 'Create a Living Artifact (project monument / evolving abstract habitat)' })
  createArtifact(
    @Param('slug') slug: string,
    @Body() dto: CreateLivingArtifactDto,
    @Req() req: Request,
  ) {
    return this.artifacts.createArtifact(slug, dto, resolveIdentity(req));
  }

  @Post('boards/:slug/artifacts/synthesize')
  @ApiOperation({ summary: 'Grand Merge ("Тихий Синтез Аида"): unite 2+ artifacts into one SYNTHESIS Meta-Artifact' })
  synthesizeArtifacts(
    @Param('slug') slug: string,
    @Body() dto: SynthesizeMetaArtifactDto,
    @Req() req: Request,
  ) {
    return this.artifacts.synthesizeArtifacts(slug, dto, resolveIdentity(req));
  }

  @Get('artifacts/:id')
  @ApiOperation({ summary: 'Get a Living Artifact with visual layers, touches, live entropy, and paradox summary' })
  getArtifact(@Param('id') id: string, @Req() req: Request) {
    return this.artifacts.getArtifact(id, resolveIdentity(req));
  }

  @Post('artifacts/:id/touch')
  @ApiOperation({ summary: 'Apply a hero touch (REFRESH / TAKEOVER / ENTROPY_CLAIM / BLESS / CONSOLIDATE / REVISIT) in LIGHT or DARK style' })
  touchArtifact(
    @Param('id') id: string,
    @Body() dto: ApplyArtifactTouchDto,
    @Req() req: Request,
  ) {
    return this.artifacts.touchArtifact(id, dto, resolveIdentity(req));
  }

  @Post('artifacts/:id/monument')
  @ApiOperation({ summary: 'Mark a Living Artifact as a post-release symbolic Monument (RELEASE_MONUMENT)' })
  markAsMonument(@Param('id') id: string, @Req() req: Request) {
    return this.artifacts.markAsMonument(id, resolveIdentity(req));
  }

  @Post('artifacts/:id/harvest')
  @ApiOperation({ summary: 'Harvest a mutated/overtaken artifact into a new linked Sub-Artifact (Fork)' })
  harvestArtifact(
    @Param('id') id: string,
    @Body() dto: HarvestSubArtifactDto,
    @Req() req: Request,
  ) {
    return this.artifacts.harvestArtifact(id, dto, resolveIdentity(req));
  }
}
