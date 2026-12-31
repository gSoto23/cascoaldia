import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  NotFoundException,
  Post,
  Put,
  Req,
  StreamableFile,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import {
  type Emergency,
  emergencySchema,
  type Entrance,
  entranceInputSchema,
  type ExamInput,
  examInputSchema,
  type ExamResult,
  type FaceInput,
  faceInputSchema,
  newPinSchema,
  type Profile,
  type ProfileSignIn,
  profileSignInSchema,
  type ReplacementInput,
  replacementInputSchema,
  type Sizes,
  sizesSchema,
  termsInputSchema,
} from '@radarepp/schema';
import type { Request } from 'express';
import { Public } from '../access/access.guard.js';
import { AccessService } from '../access/access.service.js';
import { KeptByBrowser } from '../files/kept.js';
import { readFile } from '../files/body.js';
import { CurrentWorker, WorkerGuard } from '../induction/worker.guard.js';
import type { WorkerHolder } from '../induction/worker.service.js';
import { Validate } from '../validate.js';
import { CurrentWorkerPhone, WorkerPhoneGuard } from './phone.guard.js';
import { PinsService, type WorkerPhone } from './pins.service.js';
import { ProfileService } from './profile.service.js';
import { FROM_ONE_NETWORK, NetworkLimit } from './network-limit.js';

/** Wrong PINs from one network. */
const MAX_FAILURES = 20;

/** Public because there is no PIN yet: the personal link takes its place, once. */
@Public()
@UseGuards(WorkerGuard)
@Controller('worker-access')
export class WorkerAccessController {
  constructor(@Inject(ProfileService) private readonly profiles: ProfileService) {}

  @Get()
  invited(@CurrentWorker() holder: WorkerHolder) {
    return this.profiles.invited(holder);
  }

  @Post('pin')
  @HttpCode(200)
  createPin(
    @CurrentWorker() holder: WorkerHolder,
    @Body(new Validate(newPinSchema)) { pin }: { pin: string },
  ) {
    return this.profiles.createPin(holder, pin);
  }
}

/** Public because it is the entrance of the workers, who have no account. */
@Public()
@Controller('profile/sign-in')
export class ProfileSignInController {
  private readonly limit = new NetworkLimit(MAX_FAILURES);

  constructor(
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  @Post()
  @HttpCode(200)
  signIn(@Req() request: Request, @Body(new Validate(profileSignInSchema)) input: ProfileSignIn) {
    return this.limit.signIn(request, async () => {
      const companyId = await this.access.companyAt(request.headers);
      // As unknown as a person who is not there.
      if (!companyId) throw new UnauthorizedException();
      return this.profiles.signIn(companyId, input);
    });
  }
}

/**
 * Public because it is where someone starts with only their cédula. Counted by network, so nobody
 * goes through a list of them.
 */
@Public()
@Controller('profile/entrance')
export class EntranceController {
  private readonly asked = new NetworkLimit(FROM_ONE_NETWORK);
  private readonly chosen = new NetworkLimit(FROM_ONE_NETWORK);

  constructor(
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(AccessService) private readonly access: AccessService,
  ) {}

  @Post()
  @HttpCode(200)
  async next(
    @Req() request: Request,
    @Body(new Validate(entranceInputSchema)) { idNumber }: { idNumber: string },
  ): Promise<Entrance> {
    this.asked.take(request);
    return this.profiles.entrance(await this.company(request), idNumber);
  }

  @Post('pin')
  @HttpCode(200)
  async choosePin(
    @Req() request: Request,
    @Body(new Validate(profileSignInSchema)) input: ProfileSignIn,
  ) {
    this.chosen.take(request);
    return this.profiles.replacePin(await this.company(request), input);
  }

  private async company(request: Request): Promise<string> {
    const companyId = await this.access.companyAt(request.headers);
    if (!companyId) throw new NotFoundException();
    return companyId;
  }
}

/** Public because a worker has no account: the token of the phone takes its place. */
@Public()
@UseGuards(WorkerPhoneGuard)
@Controller('profile')
export class ProfileController {
  constructor(
    @Inject(ProfileService) private readonly profiles: ProfileService,
    @Inject(PinsService) private readonly pins: PinsService,
  ) {}

  @Get()
  describe(@CurrentWorkerPhone() phone: WorkerPhone): Promise<Profile> {
    return this.profiles.describe(phone);
  }

  @Delete()
  @HttpCode(204)
  signOut(@CurrentWorkerPhone() phone: WorkerPhone): Promise<void> {
    return this.pins.disconnect(phone);
  }

  /** The version comes back, so nobody accepts a text they did not see. */
  @Post('terms')
  @HttpCode(204)
  async acceptTerms(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(termsInputSchema)) { version }: { version: string },
  ): Promise<void> {
    await this.profiles.acceptTerms(phone, version);
  }

  @Put('emergency')
  @HttpCode(204)
  setEmergency(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(emergencySchema)) input: Emergency,
  ): Promise<void> {
    return this.profiles.setEmergency(phone, input);
  }

  @Put('sizes')
  @HttpCode(204)
  setSizes(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(sizesSchema)) input: Sizes,
  ): Promise<void> {
    return this.profiles.setSizes(phone, input);
  }

  @Put('face')
  @HttpCode(204)
  allowFace(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(faceInputSchema)) { allowed }: FaceInput,
  ): Promise<void> {
    return this.profiles.allowFace(phone, allowed);
  }

  @Post('exams')
  @HttpCode(200)
  takeExam(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(examInputSchema)) input: ExamInput,
  ): Promise<ExamResult> {
    return this.profiles.takeExam(phone, input);
  }

  @Post('replacements')
  @HttpCode(204)
  askReplacement(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Body(new Validate(replacementInputSchema)) input: ReplacementInput,
  ): Promise<void> {
    return this.profiles.askReplacement(phone, input);
  }

  @Get('photo')
  @KeptByBrowser()
  async photo(@CurrentWorkerPhone() phone: WorkerPhone): Promise<StreamableFile> {
    return new StreamableFile(await this.profiles.photo(phone), { type: 'image/jpeg' });
  }

  /** The body is the JPEG itself. It waits for the manager. */
  @Put('photo')
  @HttpCode(204)
  async proposePhoto(
    @CurrentWorkerPhone() phone: WorkerPhone,
    @Req() request: Request,
  ): Promise<void> {
    await this.profiles.proposePhoto(phone, await readFile(request, 2));
  }
}
