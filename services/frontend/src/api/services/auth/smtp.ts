import { queryOptions } from '@tanstack/react-query'
import { api } from '../../client/index.ts'
import type { MessageDto, SmtpSecurityDto, SmtpSettingsDto, SmtpSettingsUpdateDto } from './contrato.ts'
import type { ConfiguracaoSmtp, EntradaDeConfiguracaoSmtp, SegurancaSmtp } from './types.ts'

const SEGURANCA: Record<SmtpSecurityDto, SegurancaSmtp> = {
  starttls: 'starttls',
  tls: 'tls',
  none: 'nenhuma',
}

const SEGURANCA_DTO: Record<SegurancaSmtp, SmtpSecurityDto> = {
  starttls: 'starttls',
  tls: 'tls',
  nenhuma: 'none',
}

export function paraConfiguracaoSmtp(dto: SmtpSettingsDto): ConfiguracaoSmtp {
  return {
    configurado: dto.configured,
    host: dto.host,
    porta: dto.port,
    seguranca: SEGURANCA[dto.security] ?? 'starttls',
    usuario: dto.username,
    remetenteEmail: dto.from_email,
    remetenteNome: dto.from_name,
    senhaSalva: dto.password_set,
    atualizadoEm: dto.updated_at,
  }
}

function paraDto(entrada: EntradaDeConfiguracaoSmtp): SmtpSettingsUpdateDto {
  return {
    host: entrada.host.trim(),
    port: entrada.porta,
    security: SEGURANCA_DTO[entrada.seguranca],
    username: entrada.usuario.trim(),
    // Vazio de propósito: o servidor entende como "manter a senha guardada".
    password: entrada.senha,
    from_email: entrada.remetenteEmail.trim(),
    from_name: entrada.remetenteNome.trim(),
  }
}

/** GET /settings/smtp (só admin). */
export async function obterConfiguracaoSmtp(signal?: AbortSignal): Promise<ConfiguracaoSmtp> {
  return paraConfiguracaoSmtp(await api.get<SmtpSettingsDto>('/auth/settings/smtp', { signal }))
}

export function configuracaoSmtpQueryOptions() {
  return queryOptions({
    queryKey: ['auth', 'configuracoes', 'smtp'] as const,
    queryFn: ({ signal }) => obterConfiguracaoSmtp(signal),
  })
}

/** PUT /settings/smtp (só admin). Devolve a configuração como ficou salva. */
export async function salvarConfiguracaoSmtp(entrada: EntradaDeConfiguracaoSmtp): Promise<ConfiguracaoSmtp> {
  return paraConfiguracaoSmtp(await api.put<SmtpSettingsDto>('/auth/settings/smtp', paraDto(entrada)))
}

/**
 * POST /settings/smtp/test (só admin) — manda um e-mail de teste com a configuração salva.
 * Sem configuração é `ApiError` 400; falha no servidor SMTP, 502. Devolve a mensagem do servidor.
 */
export async function enviarEmailDeTeste(): Promise<string> {
  return (await api.post<MessageDto>('/auth/settings/smtp/test')).message
}
