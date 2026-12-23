export function isClinicalTriageComplete(intake) {
  if (!intake) return false;
  const hasConditionChoice =
    intake.confirmed_no_conditions || (intake.serious_conditions?.length ?? 0) > 0;
  const hasSymptomChoice =
    intake.confirmed_no_symptoms || (intake.red_flag_symptoms?.length ?? 0) > 0;
  return hasConditionChoice && hasSymptomChoice;
}
