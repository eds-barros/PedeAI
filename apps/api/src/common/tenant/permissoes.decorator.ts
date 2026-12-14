import { SetMetadata } from '@nestjs/common';
import { Permissao } from '../../modules/papeis/permissoes';

export const PERMISSOES_KEY = 'permissoes';

/** Exige todas as permissões listadas, conforme o papel na empresa ativa. Verificado pelo RolesGuard. */
export const Permissoes = (...permissoes: Permissao[]) => SetMetadata(PERMISSOES_KEY, permissoes);
