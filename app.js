new Vue({
    el: "#app",

    // Store all application data
    data() {
        return {
            showCart: false,
            cart: [],
            sortBy: "subject",
            sortOrder: "asc",
            searchTerm: "",
            orderMessage: "",
            order: {
                name: "",
                phone: ""
            },
            lessons: [],
            searchResults: [],
            teachers: [],
            selectedTeacher: "",
            teacherLessons: []
        };
    },

    // Loading lessons and teachers when the page opens
    mounted() {
        this.fetchLessons().then(() => {
            this.fetchTeachers();
        });
    },

    // Watching for changes in the search input
    watch: {
        searchTerm() {
            this.fetchSearchResults();
        }
    },

    // Calculating filtered lessons and cart information
    computed: {
        // Filter lessons by selected teacher or search results, then sort
        filteredLessons() {
            let lessonsToShow;

            if (this.selectedTeacher) {
                lessonsToShow = this.teacherLessons;
            } else if (this.searchTerm.trim()) {
                lessonsToShow = this.searchResults;
            } else {
                lessonsToShow = this.lessons;
            }

            return lessonsToShow.slice().sort((a, b) => {
                let comparison = 0;

                if (a[this.sortBy] > b[this.sortBy]) {
                    comparison = 1;
                }

                if (a[this.sortBy] < b[this.sortBy]) {
                    comparison = -1;
                }

                return this.sortOrder === "asc"
                    ? comparison
                    : comparison * -1;
            });
        },

        // Calculating the total price of items in the cart
        cartTotal() {
            return this.cart.reduce(
                (total, item) => total + item.price,
                0
            );
        },

        // Customer name contains only letters and spaces
        validName() {
            return /^[A-Za-z\s]+$/.test(this.order.name);
        },

        // Phone number contains only digits
        validPhone() {
            return /^[0-9]+$/.test(this.order.phone);
        },

        // Checking whether the customer can complete checkout
        canCheckout() {
            return this.validName &&
                this.validPhone &&
                this.cart.length > 0;
        }
    },

    methods: {
        // Convert MongoDB lesson data into the format used by Vue
        formatLesson(lesson) {
            return {
                id: lesson._id,
                icon: lesson.icon,
                subject: lesson.topic,
                image: "https://M01012475-after-school-backend.onrender.com/images/" + lesson.image,
                location: lesson.location,
                price: lesson.price,
                spaces: lesson.space,
                rating: lesson.rating,
                teacherFirstname: lesson.teacherFirstname,
                teacherLastname: lesson.teacherLastname
            };
        },

        // Retrieve all lessons from the deployed backend
        fetchLessons() {
            return fetch("https://M01012475-after-school-backend.onrender.com/lessons")
                .then(response => {
                    if (!response.ok) {
                        throw new Error("Could not load lessons");
                    }

                    return response.json();
                })
                .then(data => {
                    this.lessons = data.map(lesson =>
                        this.formatLesson(lesson)
                    );
                })
                .catch(error => {
                    console.log("Error loading lessons:", error);
                });
        },

        // Search for lessons using the backend search API
        fetchSearchResults() {
            const term = this.searchTerm.trim();

            if (!term) {
                this.searchResults = [];
                return;
            }

            fetch("https://M01012475-after-school-backend.onrender.com/search?query=" + encodeURIComponent(term))
                .then(response => {
                    if (!response.ok) {
                        throw new Error("Could not search lessons");
                    }

                    return response.json();
                })
                .then(data => {
                    this.searchResults = data.map(lesson =>
                        this.formatLesson(lesson)
                    );
                })
                .catch(error => {
                    console.log("Search error:", error);
                    this.searchResults = [];
                });
        },

        // Retrieve the available teacher names from the backend
        fetchTeachers() {
            fetch("https://M01012475-after-school-backend.onrender.com/teachers")
                .then(response => {
                    if (!response.ok) {
                        throw new Error("Could not load teachers");
                    }

                    return response.json();
                })
                .then(data => {
                    this.teachers = data;
                })
                .catch(error => {
                    console.log("Error loading teachers:", error);
                });
        },

        // Retrieve lessons belonging to the selected teacher
        fetchTeacherLessons() {
            if (!this.selectedTeacher) {
                this.teacherLessons = [];
                return;
            }

            const teacher = this.selectedTeacher.split("|");

            fetch(
                "https://M01012475-after-school-backend.onrender.com/teachers/" +
                encodeURIComponent(teacher[0]) + "/" +
                encodeURIComponent(teacher[1])
            )
                .then(response => {
                    if (!response.ok) {
                        throw new Error("Could not load teacher lessons");
                    }

                    return response.json();
                })
                .then(data => {
                    this.teacherLessons = data.map(lesson => {
                        // Use the existing lesson object to keep cart spaces updated
                        const existingLesson = this.lessons.find(
                            item => item.id === lesson._id
                        );

                        return existingLesson || this.formatLesson(lesson);
                    });
                })
                .catch(error => {
                    console.log("Error loading teacher lessons:", error);
                    this.teacherLessons = [];
                });
        },

        // Add a lesson to the cart and decrease available spaces
        addToCart(lesson) {
            const selectedLesson = this.lessons.find(
                item => item.id === lesson.id
            );

            if (selectedLesson && selectedLesson.spaces > 0) {
                this.cart.push(selectedLesson);
                selectedLesson.spaces--;
            }
        },

        // Remove a lesson from the cart and restore its available space
        removeFromCart(item) {
            const index = this.cart.indexOf(item);

            if (index > -1) {
                this.cart.splice(index, 1);
                item.spaces++;
            }
        },

        // Submitting the customer order to the backend
        async submitOrder() {
            if (!this.canCheckout) return;

            // Counting how many spaces were selected for each lesson
            const lessonCounts = {};

            this.cart.forEach(item => {
                lessonCounts[item.id] =
                    (lessonCounts[item.id] || 0) + 1;
            });

            const lessonIDs = Object.keys(lessonCounts);

            const numberOfSpaces = lessonIDs.map(
                id => lessonCounts[id]
            );

            try {
                // Save the order in MongoDB
                const response = await fetch(
                    "https://M01012475-after-school-backend.onrender.com/orders",
                    {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json"
                        },
                        body: JSON.stringify({
                            name: this.order.name,
                            phone: this.order.phone,
                            lessonIDs: lessonIDs,
                            numberOfSpaces: numberOfSpaces
                        })
                    }
                );

                if (!response.ok) {
                    throw new Error("Could not save order");
                }

                // Updating the available spaces for each ordered lesson
                const updates = lessonIDs.map(id => {
                    const lesson = this.lessons.find(
                        item => item.id === id
                    );

                    return fetch(
                        "https://M01012475-after-school-backend.onrender.com/lessons/" + id,
                        {
                            method: "PUT",
                            headers: {
                                "Content-Type": "application/json"
                            },
                            body: JSON.stringify({
                                space: lesson.spaces
                            })
                        }
                    );
                });

                const results = await Promise.all(updates);

                if (results.some(result => !result.ok)) {
                    throw new Error(
                        "Order saved, but lesson spaces could not all be updated"
                    );
                }

                // Displaying success message and clear the cart
                this.orderMessage =
                    "Thank you " + this.order.name +
                    "! Your order has been submitted successfully.";

                this.cart = [];

                this.order = {
                    name: "",
                    phone: ""
                };

                this.showCart = false;

            } catch (error) {
                // Displaying an error if the order could not be completed
                console.log("Order error:", error);

                this.orderMessage =
                    "There was a problem submitting your order. Please try again.";
            }
        }
    }
});