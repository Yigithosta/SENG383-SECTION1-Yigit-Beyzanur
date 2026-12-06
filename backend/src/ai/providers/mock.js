// AI_MODE=mock (NFR-04): a fixed summary built from the input records, with no
// network call and no API key. Tests and CI always use it. It answers in the
// same JSON shape the Gemini provider asks the model for, so the parsing and
// safety checks in ai/summary.js run on it too.

const AREA_LABELS = {
  language: 'Dil',
  motor: 'Motor',
  cognitive: 'Bilişsel',
  social_emotional: 'Sosyal-duygusal',
  self_care: 'Öz bakım',
};

function createMockProvider() {
  return {
    name: 'mock',
    async generate({ role, records }) {
      const events = records.filter((r) => r.type === 'event');
      const tasks = records.filter((r) => r.type === 'task');
      const entries = records.filter((r) => r.type === 'entry');
      const done = tasks.filter((t) => t.completed).length;

      // Only the kinds of records the week has, so the text never says
      // "0 görevin 0 tanesi".
      const parts = [];
      if (events.length > 0) parts.push(`Bu hafta ${events.length} etkinlik planlandı.`);
      if (tasks.length > 0) parts.push(`${tasks.length} görevin ${done} tanesi tamamlandı.`);
      if (entries.length > 0) parts.push(`Uzmanlar ${entries.length} gözlem notu yazdı.`);

      if (role === 'specialist' && tasks.length > 0) {
        const byArea = {};
        for (const t of tasks) {
          byArea[t.area] ??= { total: 0, done: 0 };
          byArea[t.area].total += 1;
          if (t.completed) byArea[t.area].done += 1;
        }
        const areaText = Object.entries(byArea)
          .map(([area, n]) => `${AREA_LABELS[area] ?? area} ${n.done}/${n.total}`)
          .join(', ');
        parts.push(`Alanlara göre tamamlanan görevler: ${areaText}.`);
      } else {
        parts.push('Ayrıntılar için kaynak kayıtlara bakabilir, sorularınızı bağlı uzmanlarla konuşabilirsiniz.');
      }

      parts.push('(Bu metin test modunda oluşturulmuştur.)');

      return JSON.stringify({ summary: parts.join(' '), sourceIds: records.map((r) => r.sourceId) });
    },
  };
}

module.exports = { createMockProvider };
