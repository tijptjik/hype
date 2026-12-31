// TYPES
import type { RoutingPoint } from './routing.types.js'

/**
 * Requests a real browser fix, allowing network-based positioning on laptops.
 * @param geo Browser location provider, if available in this secure context.
 * @returns A device-reported origin or an actionable error for the panel's retry button.
 */
export function browserLocation(
  geo?: Pick<Geolocation, 'getCurrentPosition'>,
): Promise<RoutingPoint> {
  return new Promise((resolve, reject) => {
    if (!geo) {
      reject(
        new Error(
          'Location is unavailable. Open Hype over HTTPS in a browser with location services enabled.',
        ),
      )
      return
    }
    /** Retry unavailable or slow precise fixes once without requesting GPS accuracy. */
    const request = (precise: boolean): void => {
      try {
        geo.getCurrentPosition(
          ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
          failure => {
            if (failure.code === 1) {
              reject(
                new Error(
                  'Location permission was denied. Allow location access for this site and browser in your device settings, then try again.',
                ),
              )
            } else if (precise) {
              request(false)
            } else {
              reject(
                new Error(
                  failure.code === 3
                    ? 'Finding your location timed out. Please try again.'
                    : 'Your current location could not be found. Check your device location services and network connection, then try again.',
                ),
              )
            }
          },
          {
            enableHighAccuracy: precise,
            maximumAge: 30000,
            timeout: precise ? 8000 : 12000,
          },
        )
      } catch {
        reject(
          new Error(
            'Location access is blocked. Check browser and device permissions, then try again.',
          ),
        )
      }
    }
    request(true)
  })
}
