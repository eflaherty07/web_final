//All the items from the document we need.
const notification_area = document.querySelector("#notification"); //The user notification box.
const show_hourly = document.querySelector("#show_hourly"); //Button to show the hourly display.
const show_daily = document.querySelector("#show_daily"); //Button to show the daily display.
const location_header = document.querySelector("#location"); //Current user location display.
const time_header = document.querySelector("#time"); //Last updated time display.
const refresh = document.querySelector("#refresh"); //Refresh button, obviously.
const hourly = document.querySelector("#hourly"); //Hourly display div.
const daily = document.querySelector("#daily"); //Daily display div.
const loading = document.querySelector("#loading"); //Loading container.

//Array of query names for the various widgets in the hourly weather display. These are used to index the HTML elements in the DOM that we edit.
//I didn't want to make a whole laundry list of constants for all of them, after all you can see there's a lot of those already.
//This just makes it cleaner, since then I can also use a switch statement for organizing these!
const hourly_names = [
    "type", //Weather code (overall forecast)
    "temperature", //Min/max are shown in subtext
    "precipitation", //Amount of rain this hour (in inches)
    "wind", //Wind speed + direction
    "cloud", //Cloud coverage
    "pressure", //In mmHg
]

//Same as above but for the daily weather display.
const daily_names = [
    "type", //Weather code
    "temperature", //Min/max only
    "precipitation", //Total in inches for whole day
    "wind", //Wind (maximum)
    "uv", //UV index for the day
    "sun", //Sunrise and sunset are in the same box
    "moon", //Same for moonrise/moonset
]

//Display-ready strings for the hourly and daily widgets. These are meant to be shown to the user, not for the backend.
const hourly_display = [
    "Current Forecast",
    "Temperature",
    "Precipitation",
    "Wind Speed/Direction",
    "Cloud Coverage",
    "Air Pressure"
]

const daily_display = [
    "Overall Forecast",
    "Min/Max Temperature",
    "Total Precipitation",
    "Avg. Wind Speed/Direction",
    "Daily UV Index",
    "Sunrise/Sunset",
    "Moonrise/Moonset"
]

//Weather codes are served as a number, but obviously we want text/icons to show for them instead... You solve that with an object of arrays, obviously.
//Open-Meteo provides a convenient reference guide as to which numbers mean what weather situations, so the text is easy.
//The icons are just unicode emojis, so there probably won't be trouble displaying them in different browsers... at least I HOPE the user's using a browser that supports unicode!
const weather_code_map = {
	"0": ["Clear sky", "☀️"],
	"1": ["Mainly clear", "🌤️"],
	"2": ["Partly cloudy", "🌥️"],
	"3": ["Overcast", "☁️"],
	"45": ["Fog", "🌫️"],
	"48": ["Depositing rime fog", "🌫️"],
	"51": ["Light drizzle", "🌦️"],
	"53": ["Moderate drizzle", "🌦️"],
	"55": ["Dense drizzle", "🌦️"],
	"56": ["Light freezing drizzle", "🌦️"],
	"57": ["Dense freezing drizzle", "🌦️"],
	"61": ["Slight rain", "🌧️"],
	"63": ["Moderate rain", "🌧️"],
	"65": ["Heavy rain", "🌧️"],
	"66": ["Light freezing rain", "🌧️"],
	"67": ["Heavy freezing rain", "🌧️"],
	"71": ["Slight snowfall", "🌨️"],
	"73": ["Moderate snowfall", "🌨️"],
	"75": ["Heavy snowfall", "🌨️"],
	"77": ["Snow grains", "🌨️"],
	"80": ["Slight rain showers", "🌧️"],
	"81": ["Moderate rain showers", "🌧️"],
	"82": ["Violent rain showers", "🌧️"],
	"85": ["Slight snow showers", "🌨️"],
	"86": ["Heavy snow showers", "🌨️"],
	"95": ["Thunderstorm", "🌩️"],
	"96": ["Thunderstorm with slight hail", "🌩️"],
	"97": ["Heavy thunderstorm", "⛈️"],
	"99": ["Thunderstorm with heavy hail", "⛈️"]
}

//Bases for the API web addresses, used when constructing fetch queries.
//The weather one's complicated because we need to patch parts of it with the correct information.
const api_weather = "https://api.open-meteo.com/v1/forecast?latitude="; //Insert latitude after this one.
const api_weather_2 = "&longitude="; //Then the longitude, of course.
//Yeesh, that's a long one, ain't it?
const api_weather_3 = "&daily=weather_code,temperature_2m_min,temperature_2m_max,uv_index_max,sunrise,sunset,moonrise,moonset,precipitation_sum,wind_speed_10m_max,wind_direction_10m_dominant&models=ncep_gfs_seamless&current=temperature_2m,precipitation,weather_code,cloud_cover,surface_pressure,wind_speed_10m,wind_direction_10m&timezone=auto&forecast_days=1&wind_speed_unit=mph&temperature_unit=fahrenheit&precipitation_unit=inch"; 

const api_ip = "https://api.techniknews.net/ipgeo/";

//fetchIPGeo() updates this with the name of the location you are detected to be from. Used by updateWeather() to show the location at the top.
let location_name = "";

//If true, the update button will refuse to poll the weather statistics and give the user a message telling them to wait before trying to refresh.
//updateWeather() sets this to TRUE when it starts, and enforces a 60-second cooldown before debounce is set to false.
let debounce = false;

//If true, then the script is currently fetching the weather information.
//Used to lock the display-switching buttons so you can't mess with the loading container.
let is_loading = false;

//Used to store the timeout callback for the notification area popups.
let notification_timeout = null;

//Turns the weather date format into a more convenient and simple 12-hour clock format. Returns a string.
function convertToTwelveHours(time) {
    let was_0 = false;
    //Cut into hours/minutes segments.
    let hour = +time.slice(11,13); //Additionally convert the hour into an integer, we need to do logic on it.
    let minute = time.slice(14,16);
    if (hour == 0) { //No 00:** times in a 12-hour clock.
        hour = 12;
        was_0 = true; //Don't convert to PM if it's midnight, not midday.
    }
    if (hour >= 12 && !was_0) { //If true this should be PM time, not AM time.
        hour -= 12;
        return hour.toString() + ":" + minute + " PM";
    } else {
        return hour.toString() + ":" + minute + " AM";
    }
}

//Converts the wind direction unit from degrees to named directions. 
function convertToDirection(deg) {
    let dir = Math.round((deg) / 45) //Shift it left by 22.5 to make it so the boundaries between direction shifts aren't in awkward positions.
    switch (dir) {
        case 0:
            return "North";
        case 1:
            return "North-East";
        case 2:
            return "East";
        case 3:
            return "South-East";
        case 4:
            return "South";
        case 5:
            return "South-West";
        case 6:
            return "West";
        case 7:
            return "North-West";
        case 8:
            return "North";
    }
}

//Retrieves the client IP address's approximate location via the IPGeo API.
async function fetchIPGeo() {
    try {
        let ip = await fetch(api_ip);
        if (!ip.ok) {
            return null;
        }
        let realip = await ip.json();
        location_name = realip.city + ", " + realip.regionName + ", " + realip.country;
        return [realip.lat,realip.lon];
    } catch (err) {
        return null
    }

}

//Using the provided information, grab weather information from the Open-Meteo API.
//The latlong is a table that holds the latitude in it's first index and the longitude in it's second.
//Why'd I do it like that, exactly? Personally I think one variable is better than two, and that "latlong" is a cool phrase and I wanted to use it.
async function fetchWeatherData() {
    try {
        let latlong = await fetchIPGeo(); //Get location info first!
        if (latlong == null) {
            return null; //Sorry nothing
        }
        let weather = await fetch(api_weather + latlong[0] + api_weather_2 + latlong[1] + api_weather_3); //Build and send the fetch request.
        if (!weather.ok) {
            return null;
        }
        let result = await weather.json(); //Parse the JSON we got first...
        return result;
    } catch (err) {
        return null;
    }
}

//The big function that does ALL THE THINGS (handles the update process for the weather displays).
//This is what is called when the page is loaded and when you hit the refresh button.
//If fetching fails, it will display an error notification to the user and fill the widgets with placeholder info.
async function updateWeather() {

    if (debounce) {
        if (notification_timeout != null)
            clearTimeout(notification_timeout);
        notification_area.classList.remove("invisible");
        notification_area.innerText = "Please wait a minute before refreshing again. The refresh button will brighten when available.";
        notification_timeout = setTimeout(function() {
            notification_area.classList.add("invisible");
        },10000); //Disappears after 10 seconds.
        return; //Nuh-uh!
    }
    //K, we're good, let's do the actual updating.
    debounce = true;
    refresh.id = "debounce";
    setTimeout(function() { 
        debounce = false; 
        refresh.id = "refresh";
    },60000); //We don't wait for that, you see, we just tell it to do that in the background.
    is_loading = true;

    let remember = hourly.classList.contains("invisible"); //If true, then we show the daily list on return. If false, we show the hourly list.
    if (remember)
        daily.classList.add("invisible");
    else
        hourly.classList.add("invisible");

    loading.classList.remove("invisible");

    w_data = await fetchWeatherData(); //Get our JSON weather data.

    loading.classList.add("invisible");
    if (remember)
        daily.classList.remove("invisible");
    else
        hourly.classList.remove("invisible");

    is_loading = false;

    if (w_data == null) { //Wuh-oh...
        if (notification_timeout != null)
            clearTimeout(notification_timeout);
        notification_area.classList.remove("invisible");
        notification_area.innerText = "Failed to obtain weather information. Check your internet connection and try again later.";
        notification_timeout = setTimeout(function() {
            notification_area.classList.add("invisible");
        },10000); //Disappears after 10 seconds.
        return;
    }

    //Update header text first-thing, it's easy.
    location_header.innerText = "Your Location: " + location_name;
    time_header.innerText = "Last Updated: " + convertToTwelveHours(w_data.current.time);

    //First update the hourly stuff.
    for (i = 0; i < hourly_names.length; i++) {
        let name = hourly_names[i]
        let widget = hourly.querySelector("#" + name);
        switch (name) {
            case "type":
                widget.querySelector("#type_icon").innerText = weather_code_map[w_data.current.weather_code.toString()][1];
                widget.querySelector("#widget_header").innerText = weather_code_map[w_data.current.weather_code.toString()][0];
                break;
            case "temperature":
                widget.querySelector("#widget_data").innerText = w_data.current.temperature_2m + "°F";
                widget.querySelector("#widget_subtext").innerText = w_data.daily.temperature_2m_min[0] + "°F Lo | " + w_data.daily.temperature_2m_max[0] + "°F Hi";
                break;
            case "precipitation":
                widget.querySelector("#widget_data").innerText = w_data.current.precipitation + " in.";
                break;
            case "wind":
                widget.querySelector("#widget_data").innerText = w_data.current.wind_speed_10m + " mph";
                widget.querySelector("#widget_subtext").innerText = w_data.current.wind_direction_10m + "° " + convertToDirection(w_data.current.wind_direction_10m);
                widget.querySelector("#wind_direction").setAttribute("style","rotate: " + w_data.current.wind_direction_10m + "deg;");
                break;
            case "cloud":
                widget.querySelector("#widget_data").innerText = w_data.current.cloud_cover + "%";
                break;
            case "pressure":
                //Pressure has extra work because we gotta convert it to mmHg properly first, the API only gives in hPa!
                widget.querySelector("#widget_data").innerText = ((w_data.current.surface_pressure / (1013.25)) * 29.92).toString().slice(0, 5) + " mmHg";
                break;
        }
    }
    //Then do the daily stuff.
    for (i = 0; i < daily_names.length; i++) {
        let name = daily_names[i]
        let widget = daily.querySelector("#" + name);
        switch (name) {
            case "type":
                widget.querySelector("#type_icon").innerText = weather_code_map[w_data.daily.weather_code[0].toString()][1];
                widget.querySelector("#widget_header").innerText = weather_code_map[w_data.daily.weather_code[0].toString()][0];
                break;
            case "temperature":
                widget.querySelector("#widget_data").innerText = w_data.daily.temperature_2m_min[0] + "°F | " + w_data.daily.temperature_2m_max[0] + "°F";
                break;
            case "precipitation":
                widget.querySelector("#widget_data").innerText = w_data.daily.precipitation_sum[0] + " in.";
                break;
            case "wind":
                widget.querySelector("#widget_data").innerText = w_data.daily.wind_speed_10m_max[0] + " mp/h";
                widget.querySelector("#widget_subtext").innerText = w_data.daily.wind_direction_10m_dominant[0] + "° " + convertToDirection(w_data.daily.wind_direction_10m_dominant[0]);
                widget.querySelector("#wind_direction").setAttribute("style","rotate: " + w_data.daily.wind_direction_10m_dominant + "deg;");
                break;
            case "uv":
                widget.querySelector("#widget_data").innerText = w_data.daily.uv_index_max[0];
                break;
            case "sun":
                widget.querySelector("#rise").innerText = "☀️ rises at: " + convertToTwelveHours(w_data.daily.sunrise[0]);
                widget.querySelector("#set").innerText = "☀️ sets at: " + convertToTwelveHours(w_data.daily.sunset[0]);
                break;
            case "moon":
                widget.querySelector("#rise").innerText = "🌕 rises at: " + convertToTwelveHours(w_data.daily.moonrise[0]);
                widget.querySelector("#set").innerText = "🌕 sets at: " + convertToTwelveHours(w_data.daily.moonset[0]);
                break;
        }
    }
}

//The two switch functions make the menus mutually exclusive, you CANNOT have both visible at once.
//The buttons will also ignore user input if the display is currently being refreshed, so you can't mess with it that way.

//Shows the hourly weather menu.
function switchHourly() {
    if (is_loading)
        return;
    hourly.classList.remove("invisible");
    daily.classList.add("invisible");
}

//Shows the daily weather menu.
function switchDaily() {
    if (is_loading)
        return;
    hourly.classList.add("invisible");
    daily.classList.remove("invisible");
}

//Creates all the HTML elements that contain the weather information dynamically.
//No use hard-coding all of that into the HTML itself, after all.
function initGrid() {
    hourly_names.forEach(function(n, i) {
        let obj = document.createElement("div");
        obj.classList.add("widget");
        obj.id = n;
        let title = document.createElement("h2");
        title.id= "widget_title";
        title.innerText = hourly_display[i];
        obj.appendChild(title);
        switch (n) {
            case "type":
                icon = document.createElement("p");
                icon.id = "type_icon"
                obj.appendChild(icon)
                header = document.createElement("h3");
                header.id = "widget_header";
                obj.appendChild(header);
                break;
            case "temperature":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                subtext = document.createElement("p");
                subtext.id = "widget_subtext";
                obj.appendChild(subtext);
                break;
            case "precipitation":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
            case "wind":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                subtext = document.createElement("p");
                subtext.id = "widget_subtext";
                obj.appendChild(subtext);
                arrow = document.createElement("img");
                arrow.id = "wind_direction";
                arrow.setAttribute("src","images/arrow.svg");
                obj.appendChild(arrow);
                break;
            case "cloud":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
            case "pressure":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
        }
        hourly.appendChild(obj);
    })
    daily_names.forEach(function(n, i) {
        let obj = document.createElement("div");
        obj.classList.add("widget");
        obj.id = n;
        let title = document.createElement("h2");
        title.id= "widget_title";
        title.innerText = daily_display[i];
        obj.appendChild(title);
        switch (n) {
            case "type":
                icon = document.createElement("p");
                icon.id = "type_icon"
                obj.appendChild(icon)
                header = document.createElement("h3");
                header.id = "widget_header";
                obj.appendChild(header);
                break;
            case "temperature":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
            case "precipitation":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
            case "wind":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                subtext = document.createElement("p");
                subtext.id = "widget_subtext";
                obj.appendChild(subtext);
                arrow = document.createElement("img");
                arrow.id = "wind_direction";
                arrow.setAttribute("src","images/arrow.svg");
                obj.appendChild(arrow);
                break;
            case "uv":
                data = document.createElement("h3");
                data.id = "widget_data";
                obj.appendChild(data);
                break;
            case "sun":
                rise = document.createElement("h3");
                rise.id = "rise";
                obj.appendChild(rise);
                set = document.createElement("h3");
                set.id = "set";
                obj.appendChild(set);
                break;
            case "moon":
                rise = document.createElement("h3");
                rise.id = "rise";
                obj.appendChild(rise);
                set = document.createElement("h3");
                set.id = "set";
                obj.appendChild(set);
                break;
        }
        daily.appendChild(obj);
    })
}

initGrid();
//updateWeather();

//Event listeners for user UI input.
refresh.addEventListener("click",updateWeather);
show_hourly.addEventListener("click",switchHourly);
show_daily.addEventListener("click",switchDaily);