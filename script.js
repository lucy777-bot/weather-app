// Using Open-Meteo API (No API key required, completely free)
const GEOCODING_URL = 'https://geocoding-api.open-meteo.com/v1/search';
const WEATHER_URL = 'https://api.open-meteo.com/v1/forecast';

// DOM elements
const cityInput = document.getElementById('cityInput');
const searchBtn = document.getElementById('searchBtn');
const weatherInfo = document.getElementById('weatherInfo');
const loading = document.getElementById('loading');
const error = document.getElementById('error');
const suggestionsBox = document.getElementById('suggestions');

let debounceTimer;
let map;
let marker;



// List of common states/regions to filter out
const statesAndRegions = [
  'gujarat', 'maharashtra', 'rajasthan', 'punjab', 'haryana', 'uttar pradesh', 'madhya pradesh',
  'bihar', 'west bengal', 'karnataka', 'tamil nadu', 'kerala', 'andhra pradesh', 'telangana',
  'odisha', 'assam', 'jharkhand', 'chhattisgarh', 'uttarakhand', 'himachal pradesh', 'goa',
  'california', 'texas', 'florida', 'new york', 'pennsylvania', 'illinois', 'ohio', 'georgia',
  'north carolina', 'michigan', 'new jersey', 'virginia', 'washington', 'arizona', 'massachusetts',
  'tennessee', 'indiana', 'missouri', 'maryland', 'wisconsin', 'colorado', 'minnesota', 'south carolina',
  'alabama', 'louisiana', 'kentucky', 'oregon', 'oklahoma', 'connecticut', 'utah', 'iowa', 'nevada',
  'arkansas', 'mississippi', 'kansas', 'new mexico', 'nebraska', 'west virginia', 'idaho', 'hawaii',
  'new hampshire', 'maine', 'montana', 'rhode island', 'delaware', 'south dakota', 'north dakota',
  'alaska', 'vermont', 'wyoming', 'bavaria', 'saxony', 'hesse', 'thuringia', 'brandenburg'
];

// Check if input is a state/region
function isStateOrRegion(name) {
  return statesAndRegions.includes(name.toLowerCase());
}

// Fetch weather data
async function getWeather(city) {
  try {
    showLoading();
    hideError();
    hideWeatherInfo();
    removeShakeAnimation();

    // Check if user entered a known state/region
    if (isStateOrRegion(city)) {
      throw new Error('⚠️ Please enter a city name, not a state or region!');
    }

    // Step 1: Get coordinates for the city
    const geoResponse = await fetch(
      `${GEOCODING_URL}?name=${encodeURIComponent(city)}&count=10&language=en&format=json`
    );
    const geoData = await geoResponse.json();

    if (!geoData.results || geoData.results.length === 0) {
      throw new Error('❌ City not found! Please enter a valid city name.');
    }

    // Filter out results where name matches admin1 (state/region)
    const cityResults = geoData.results.filter(result => {
      const isState = result.admin1 && result.name.toLowerCase() === result.admin1.toLowerCase();
      const isKnownState = isStateOrRegion(result.name);
      return !isState && !isKnownState && result.feature_code !== 'ADM1';
    });

    if (cityResults.length === 0) {
      throw new Error('⚠️ Please enter a city name, not a state or region!');
    }

    const location = cityResults[0];
    const { latitude, longitude, name, country } = location;

    // Step 2: Get weather data using coordinates
    const weatherResponse = await fetch(
      `${WEATHER_URL}?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m,surface_pressure&timezone=auto`
    );
    const weatherData = await weatherResponse.json();

    if (!weatherResponse.ok) {
      throw new Error('⚠️ Unable to fetch weather data. Please try again.');
    }

    displayWeather({ location: { name, country, latitude, longitude }, weather: weatherData.current });
  } catch (err) {
    showError(err.message);
    shakeSearchBar();
  } finally {
    hideLoading();
  }
}

// Weather code to description mapping (WMO Weather interpretation codes)
function getWeatherDescription(code) {
  const descriptions = {
    0: 'Clear sky',
    1: 'Mainly clear',
    2: 'Partly cloudy',
    3: 'Overcast',
    45: 'Foggy',
    48: 'Foggy',
    51: 'Light drizzle',
    53: 'Moderate drizzle',
    55: 'Dense drizzle',
    61: 'Slight rain',
    63: 'Moderate rain',
    65: 'Heavy rain',
    71: 'Slight snow',
    73: 'Moderate snow',
    75: 'Heavy snow',
    77: 'Snow grains',
    80: 'Slight rain showers',
    81: 'Moderate rain showers',
    82: 'Violent rain showers',
    85: 'Slight snow showers',
    86: 'Heavy snow showers',
    95: 'Thunderstorm',
    96: 'Thunderstorm with hail',
    99: 'Thunderstorm with hail'
  };
  return descriptions[code] || 'Unknown';
}

// Weather code to icon mapping
function getWeatherIcon(code) {
  if (code === 0) return '☀️';
  if (code <= 3) return '☁️';
  if (code <= 48) return '🌫️';
  if (code <= 55) return '🌦️';
  if (code <= 65) return '🌧️';
  if (code <= 77) return '❄️';
  if (code <= 82) return '🌧️';
  if (code <= 86) return '❄️';
  if (code >= 95) return '⛈️';
  return '🌤️';
}

// Initialize map
function initMap(lat, lng, cityName) {
  // Remove existing map if any
  if (map) {
    map.remove();
    map = null;
  }
  
  // Create new map
  map = L.map('map', {
    center: [lat, lng],
    zoom: 11,
    zoomControl: true,
    scrollWheelZoom: false
  });
  
  // Add tile layer (OpenStreetMap)
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap',
    maxZoom: 18,
    minZoom: 3
  }).addTo(map);
  
  // Add custom marker
  const customIcon = L.divIcon({
    className: 'custom-marker',
    html: '<div style="background: linear-gradient(135deg, #0093E9 0%, #00D4FF 100%); width: 30px; height: 30px; border-radius: 50%; border: 3px solid white; box-shadow: 0 4px 10px rgba(0,0,0,0.3);"></div>',
    iconSize: [30, 30],
    iconAnchor: [15, 15]
  });
  
  marker = L.marker([lat, lng], { icon: customIcon }).addTo(map)
    .bindPopup(`<b>${cityName}</b>`)
    .openPopup();
  
  // Force map to recalculate size
  setTimeout(() => {
    map.invalidateSize();
  }, 100);
}

// Display weather data
function displayWeather(data) {
  const { location, weather } = data;
  
  document.getElementById('cityName').textContent = `${location.name}, ${location.country}`;
  document.getElementById('temperature').textContent = `${Math.round(weather.temperature_2m)}°C`;
  document.getElementById('description').textContent = getWeatherDescription(weather.weather_code);
  document.getElementById('feelsLike').textContent = `${Math.round(weather.temperature_2m)}°C`;
  document.getElementById('humidity').textContent = `${weather.relative_humidity_2m}%`;
  document.getElementById('windSpeed').textContent = `${weather.wind_speed_10m} km/h`;
  document.getElementById('pressure').textContent = `${weather.surface_pressure} hPa`;
  document.getElementById('weatherIcon').textContent = getWeatherIcon(weather.weather_code);
  
  showWeatherInfo();
  
  // Initialize map after DOM is visible - delay to ensure container is rendered
  setTimeout(() => {
    initMap(location.latitude, location.longitude, location.name);
  }, 100);
}

// UI helper functions
function showLoading() {
  loading.classList.add('active');
}

function hideLoading() {
  loading.classList.remove('active');
}

function showError(message) {
  error.textContent = message;
  error.classList.add('active');
}

function hideError() {
  error.classList.remove('active');
}

function showWeatherInfo() {
  weatherInfo.classList.add('active');
}

function hideWeatherInfo() {
  weatherInfo.classList.remove('active');
}

// Shake search bar animation
function shakeSearchBar() {
  const inputWrapper = document.querySelector('.input-wrapper');
  inputWrapper.classList.add('shake');
  
  // Remove shake class after animation completes
  setTimeout(() => {
    inputWrapper.classList.remove('shake');
  }, 500);
}

// Remove shake animation
function removeShakeAnimation() {
  const inputWrapper = document.querySelector('.input-wrapper');
  inputWrapper.classList.remove('shake');
}

// Fetch city suggestions
async function getCitySuggestions(query) {
  if (query.length < 1) {
    hideSuggestions();
    return;
  }

  try {
    const response = await fetch(
      `${GEOCODING_URL}?name=${encodeURIComponent(query)}&count=10&language=en&format=json`
    );
    const data = await response.json();

    if (data.results && data.results.length > 0) {
      displaySuggestions(data.results);
    } else {
      hideSuggestions();
    }
  } catch (err) {
    hideSuggestions();
  }
}

// Display suggestions
function displaySuggestions(cities) {
  suggestionsBox.innerHTML = '';
  
  // Filter out only known states and ADM1 (first-level administrative divisions)
  let cityResults = cities.filter(city => {
    const isKnownState = isStateOrRegion(city.name);
    const isFirstLevelAdmin = city.feature_code === 'ADM1';
    return !isKnownState && !isFirstLevelAdmin;
  });
  
  if (cityResults.length === 0) {
    hideSuggestions();
    return;
  }
  
  // Remove duplicates based on city name and country
  const uniqueCities = [];
  const seenNames = new Set();
  
  cityResults.forEach(city => {
    const cityKey = `${city.name.toLowerCase()}-${city.country}`;
    if (!seenNames.has(cityKey)) {
      seenNames.add(cityKey);
      uniqueCities.push(city);
    }
  });
  
  // Limit to 5 suggestions for better UX
  const limitedCities = uniqueCities.slice(0, 5);
  
  if (limitedCities.length === 0) {
    hideSuggestions();
    return;
  }
  
  limitedCities.forEach(city => {
    const suggestionItem = document.createElement('div');
    suggestionItem.className = 'suggestion-item';
    suggestionItem.textContent = `${city.name}, ${city.country}`;
    
    suggestionItem.addEventListener('click', () => {
      cityInput.value = city.name;
      hideSuggestions();
      getWeather(city.name);
    });
    
    suggestionsBox.appendChild(suggestionItem);
  });
  
  suggestionsBox.classList.add('active');
}

// Hide suggestions
function hideSuggestions() {
  suggestionsBox.classList.remove('active');
  suggestionsBox.innerHTML = '';
}

// Event listeners
searchBtn.addEventListener('click', () => {
  const city = cityInput.value.trim();
  if (city) {
    getWeather(city);
    hideSuggestions();
  }
});

cityInput.addEventListener('input', (e) => {
  const query = e.target.value.trim();
  
  // Clear weather data if input is empty
  if (query === '') {
    hideWeatherInfo();
    hideError();
    hideSuggestions();
    return;
  }
  
  // Debounce the API call - shorter delay for better responsiveness
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    getCitySuggestions(query);
  }, 200);
});

cityInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') {
    const city = cityInput.value.trim();
    if (city) {
      getWeather(city);
      hideSuggestions();
    }
  }
});

// Close suggestions when clicking outside
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-box')) {
    hideSuggestions();
  }
});

