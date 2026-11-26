import { config } from '../config/env'
import { createHttpClient } from './http-client'

/** The single client every feature uses to talk to the API. */
export const http = createHttpClient(config.apiUrl)
