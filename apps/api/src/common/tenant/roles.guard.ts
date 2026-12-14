import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Papel } from '@prisma/client';
import { Permissao, PERMISSOES_POR_PAPEL } from '../../modules/papeis/permissoes';
import { PAPEIS_KEY } from './papeis.decorator';
import { PERMISSOES_KEY } from './permissoes.decorator';
import { IS_PUBLIC_KEY } from './public.decorator';
import { UsuarioAutenticado } from './usuario-autenticado';

const MENSAGEM = 'Você não tem permissão para esta ação.';

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const alvos = [context.getHandler(), context.getClass()];
    const publico = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, alvos);
    if (publico) return true;

    const papeis = this.reflector.getAllAndOverride<Papel[]>(PAPEIS_KEY, alvos);
    const permissoes = this.reflector.getAllAndOverride<Permissao[]>(PERMISSOES_KEY, alvos);
    if (!papeis?.length && !permissoes?.length) return true;

    const req = context.switchToHttp().getRequest<{ user?: UsuarioAutenticado }>();
    const papel = req.user?.papel;
    if (!papel) throw new ForbiddenException(MENSAGEM);

    if (papeis?.length && !papeis.includes(papel)) {
      throw new ForbiddenException(MENSAGEM);
    }
    if (permissoes?.length) {
      const doPapel = PERMISSOES_POR_PAPEL[papel] ?? [];
      if (!permissoes.every((permissao) => doPapel.includes(permissao))) {
        throw new ForbiddenException(MENSAGEM);
      }
    }
    return true;
  }
}
