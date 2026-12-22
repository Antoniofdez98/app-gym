import { Redirect } from 'expo-router';

/** «Mis reservas» es ahora una vista de «Clases». La dirección antigua sigue sirviendo. */
export default function Bookings() {
  return <Redirect href={{ pathname: '/', params: { view: 'mine' } }} />;
}
