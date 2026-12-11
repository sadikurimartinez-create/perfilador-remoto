import { analyzeBrokenWindowsWithVision } from './googleVision';

/** Uses the production acquisition path and credential selection; contains no dossier image. */
export async function probeGoogleVision() {
  const imageBase64='iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAABHNCSVQICAgIfAhkiAAAAAFzUkdCAK7OHOkAAACxSURBVHic7dvRCcQwDMDQy9H9V3Z3aAqPEmmAIIS/jLNmZn4H89cCmgJoAU0BtICmAFpAUwAtoCmAFtAUQAtoCqAFNNfuA2utd0wesrvOOH4CCqAFNAXQApoCaAFNAbSApgBaQFMALaApgBbQFEALaAqgBTQF0AKaAmgBTQG0gKYAWkBTAC2gKYAW0GzfB3z9u8HxE1AALaApgBbQFEALaAqgBTQF0AKaAmgBTQG0gOYGZvIKfYb+IVYAAAAASUVORK5CYII=';
  const result=await analyzeBrokenWindowsWithVision({imageBase64});
  return {available:result!==null,labels:result?.labels.length??0,objects:result?.localizedObjects.length??0,ocr:result?.ocrObservations.length??0};
}
