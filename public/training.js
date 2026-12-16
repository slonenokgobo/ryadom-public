export const minimum=5
export const updateMinimum=10
export const evaluationSize=count=>Math.max(5,Math.ceil(count/5))
export const requiredMatches=size=>Math.ceil(size*4/5)
export const nextBatch=({score,size})=>score*5>=size*3?5:score*5>=size*2?10:15
