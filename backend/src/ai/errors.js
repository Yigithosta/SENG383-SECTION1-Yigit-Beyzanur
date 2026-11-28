// An AI summary that could not be produced. The route turns it into the usual
// { error: { code, message } } answer with this status.
class AiError extends Error {
  constructor(code, message, status = 502) {
    super(message);
    this.name = 'AiError';
    this.code = code;
    this.status = status;
  }
}

const AI_ERRORS = {
  notConfigured: () =>
    new AiError('AI_NOT_CONFIGURED', 'Yapay zekâ özeti bu sunucuda yapılandırılmamış.', 503),
  unavailable: () =>
    new AiError('AI_UNAVAILABLE', 'Yapay zekâ özeti şu anda oluşturulamadı. Lütfen daha sonra tekrar deneyin.'),
  invalidResponse: () =>
    new AiError('AI_INVALID_RESPONSE', 'Yapay zekâ beklenen biçimde bir özet döndürmedi. Lütfen tekrar deneyin.'),
  unsafeResponse: () =>
    new AiError(
      'AI_UNSAFE_RESPONSE',
      'Oluşturulan özet güvenlik kontrolünden geçmedi ve gösterilmedi. Kayıtları doğrudan inceleyebilirsiniz.'
    ),
};

module.exports = { AiError, AI_ERRORS };
