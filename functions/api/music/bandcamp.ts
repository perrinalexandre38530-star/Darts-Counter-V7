import { handleBandcampRelay } from '../../../shared/bandcampRelay.mjs';
export const onRequest = ({request}: {request:Request}) => handleBandcampRelay(request);
