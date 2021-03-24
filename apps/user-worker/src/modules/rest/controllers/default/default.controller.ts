import { Controller, Get, Redirect } from '@nestjs/common';
import { ApiExcludeEndpoint } from '@nestjs/swagger';

@Controller()
export class DefaultController {

  @Get()
  @ApiExcludeEndpoint(true)
  @Redirect('/docs', 301)
  public redirectToMain() {}
}
