# Changelog

## [0.2.0](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/compare/auth-service-v0.1.0...auth-service-v0.2.0) (2026-12-01)


### Features

* **auth-service:** adiciona recuperação de senha por e-mail ([fc7361e](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/fc7361e4f9996502603c2df1289dc6140190d891))
* **auth-service:** auto swagger doc ([7b9723c](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/7b9723cc42f0e757fa6a27ebdc013b501ad8eb79))
* **auth-service:** create admin user on migration first run ([9c13854](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/9c138542249c8c9139bc8011a4d14057219fbb86))
* **auth-service:** habilitar CORS para o front chamar o serviço de outra origem ([87b2682](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/87b2682995d1a2563296e69c52b0e7803c7b2c4f))
* **auth-service:** initial auth service ([1b53c9a](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/1b53c9a2b716d705e938b78dd199ddb38dc9d0ec))
* **auth-service:** initial auth service ([83a4d5c](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/83a4d5c3adc40ee057a4e923231c5c3b0c7132f5))
* **auth-service:** recuperação de senha por e-mail e configuração SMTP ([3352903](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/335290301aa969732f9991df92b31605a8f9cae4))
* front chama os serviços direto, com as URLs em config.js gravado no deploy ([debb275](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/debb27536fa76178265d94e6579ff6fc3d60f7b4))
* **frontend, auth-service:** tela de criar, desativar e trocar senha de usuários ([c9b211a](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/c9b211ae307c399cc4c97ebc3682766820e95c10))
* **frontend, auth-service:** tela de criar, desativar e trocar senha de usuários ([22c02b8](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/22c02b8e6bd460ef85d136cca30c652ba1671471))


### Bug Fixes

* **auth-service, frontend:** limite de 72 bytes na senha e bloqueio de auto-desativação ([b30575d](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/b30575ddf5db28e822a705a3cc73699d31a2fb28))
* **auth-service:** aguarda e-mails em envio no desligamento ([36e8af7](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/36e8af797112134f83d611266460b198c4b7e775))
* **auth-service:** bloqueia login e refresh de usuário inativo ou banido ([e43eef4](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/e43eef469763f3deeb5cccfc90d385def0b6633c))
* **auth-service:** bloqueia login e refresh de usuário inativo ou banido ([98f30f2](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/98f30f22d9742524f65baa2ad1fb0cd45a22892b)), closes [#313](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/issues/313)
* **auth-service:** evita atualização perdida na redefinição de senha ([c2176e4](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/c2176e4a3c24b18c4e0f1d9fede61b2c7425eb09))
* **auth-service:** grava só as colunas alteradas no login, refresh e admin ([9db6928](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/9db6928ce2bd259794c40d8679e986cd42d9b496)), closes [#313](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/issues/313)
* **auth-service:** impede falsificação da expiração do captcha ([379ba7b](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/379ba7b19d729513a1ae5f5f28d0bcc957436937))
* **auth-service:** responde 400 para senha acima de 72 bytes na redefinição ([5eee185](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/5eee185ee334202f83131dcf11b404bdf7fb3e6f))
* **frontend, auth-service:** travar modais de usuários durante o salvamento ([d2fc64c](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/d2fc64c1464231f47c56237cbb122229bb4c6990))
* resolve conflitos do [#324](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/issues/324) com a main ([d3f8a05](https://github.com/PUCRS-PES-2026-2-Grupo-4/mdca/commit/d3f8a05d49c48ccec1d8367084728a4ce1a1aee1))
