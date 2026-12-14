const PROJECT_CHART_SETTING_PREFIXES = [
    'crack_survey_prop_spacing_mode_',
    'crack_survey_prop_tick_style_',
    'crack_survey_count_axis_',
    'crack_survey_spacing_mode_',
    'crack_survey_spacing_tick_style_',
    'crack_survey_spacing_axis_'
];

/**
 * Copy per-project chart & axis preferences stored in localStorage to a cloned project.
 * @param {string|number} sourceProjectId
 * @param {string|number} targetProjectId
 */
export function cloneProjectChartSettings(sourceProjectId, targetProjectId) {
    if (!sourceProjectId || !targetProjectId) return;
    try {
        for (const prefix of PROJECT_CHART_SETTING_PREFIXES) {
            const value = localStorage.getItem(`${prefix}${sourceProjectId}`);
            if (value !== null) {
                localStorage.setItem(`${prefix}${targetProjectId}`, value);
            }
        }
    } catch (err) {
        console.warn('Failed to clone chart settings from localStorage:', err);
    }
}
